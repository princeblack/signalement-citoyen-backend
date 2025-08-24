const bcrypt = require('bcryptjs');
const User = require('../models/User');
const EmailResetToken = require('../models/EmailResetToken');
const emailService = require('../services/emailService');

// Limite de taux pour les emails (5 emails par 15 minutes par IP)
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_REQUESTS = 5;

const checkRateLimit = (ip) => {
  const now = Date.now();
  const userRequests = rateLimitMap.get(ip) || [];
  
  // Nettoyer les anciennes requêtes
  const recentRequests = userRequests.filter(time => now - time < RATE_LIMIT_WINDOW);
  
  if (recentRequests.length >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  
  recentRequests.push(now);
  rateLimitMap.set(ip, recentRequests);
  return true;
};

const sendPasswordResetEmail = async (req, res) => {
  try {
    const { email } = req.body;
    const clientIP = req.ip || req.connection.remoteAddress;

    // Validation de l'email
    if (!email || !email.trim()) {
      return res.status(400).json({ 
        message: 'Email requis' 
      });
    }

    if (!email.includes('@')) {
      return res.status(400).json({ 
        message: 'Format d\'email invalide' 
      });
    }

    // Vérification du rate limiting
    if (!checkRateLimit(clientIP)) {
      return res.status(429).json({
        message: 'Trop de tentatives. Veuillez attendre 15 minutes avant de réessayer.',
        retryAfter: RATE_LIMIT_WINDOW / 1000
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Vérifier si l'utilisateur existe
    const user = await User.findOne({ email: normalizedEmail });
    
    if (!user) {
      // Pour des raisons de sécurité, on ne révèle pas si l'email existe
      return res.status(200).json({
        message: 'Si cet email existe dans notre système, un lien de réinitialisation a été envoyé.',
        email: normalizedEmail
      });
    }

    // Générer le token de réinitialisation
    const resetToken = emailService.generateResetToken();

    // Créer l'entrée en base de données
    await EmailResetToken.createResetToken(normalizedEmail, user._id, resetToken);

    // Envoyer l'email
    const emailResult = await emailService.sendPasswordResetEmail(
      normalizedEmail, 
      resetToken, 
      user.preferences?.language || 'fr'
    );

    console.log('Email reset envoyé:', {
      email: normalizedEmail,
      userId: user._id,
      messageId: emailResult.messageId
    });

    // Réponse de succès (même format que SMS pour cohérence)
    const response = {
      message: 'Email de réinitialisation envoyé avec succès',
      email: normalizedEmail,
      expiresIn: '1 heure'
    };

    // En mode développement, inclure le token pour les tests
    if (process.env.NODE_ENV === 'development') {
      response.resetToken = resetToken;
      response.resetUrl = emailResult.resetUrl;
    }

    res.status(200).json(response);

  } catch (error) {
    console.error('Erreur envoi email reset:', error);
    res.status(500).json({
      message: 'Erreur lors de l\'envoi de l\'email de réinitialisation'
    });
  }
};

const resetPasswordWithEmail = async (req, res) => {
  try {
    const { email, token, newPassword } = req.body;

    // Validation des données
    if (!email || !token || !newPassword) {
      return res.status(400).json({
        message: 'Email, token et nouveau mot de passe requis'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        message: 'Le mot de passe doit contenir au moins 6 caractères'
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Vérifier le token
    const tokenVerification = await EmailResetToken.verifyToken(normalizedEmail, token);
    
    if (!tokenVerification.valid) {
      return res.status(400).json({
        message: tokenVerification.error
      });
    }

    // Récupérer l'utilisateur
    const user = await User.findById(tokenVerification.userId);
    if (!user) {
      return res.status(404).json({
        message: 'Utilisateur non trouvé'
      });
    }

    // Hasher le nouveau mot de passe
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    // Mettre à jour le mot de passe
    user.password = hashedPassword;
    await user.save();

    console.log('Mot de passe réinitialisé par email:', {
      userId: user._id,
      email: normalizedEmail
    });

    res.status(200).json({
      message: 'Mot de passe réinitialisé avec succès',
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });

  } catch (error) {
    console.error('Erreur reset password email:', error);
    res.status(500).json({
      message: 'Erreur lors de la réinitialisation du mot de passe'
    });
  }
};

const verifyResetToken = async (req, res) => {
  try {
    const { email, token } = req.query;

    if (!email || !token) {
      return res.status(400).json({
        message: 'Email et token requis'
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Vérifier le token sans le marquer comme utilisé
    const resetToken = await EmailResetToken.findOne({
      email: normalizedEmail,
      token: token,
      used: false
    });

    if (!resetToken) {
      return res.status(400).json({
        valid: false,
        message: 'Token invalide ou expiré'
      });
    }

    // Récupérer les informations de l'utilisateur
    const user = await User.findById(resetToken.userId).select('name email');
    
    if (!user) {
      return res.status(404).json({
        valid: false,
        message: 'Utilisateur non trouvé'
      });
    }

    res.status(200).json({
      valid: true,
      message: 'Token valide',
      user: {
        name: user.name,
        email: user.email
      }
    });

  } catch (error) {
    console.error('Erreur vérification token email:', error);
    res.status(500).json({
      valid: false,
      message: 'Erreur lors de la vérification du token'
    });
  }
};

const getEmailStats = async (req, res) => {
  try {
    const stats = await EmailResetToken.getStats();
    
    res.status(200).json({
      message: 'Statistiques email récupérées',
      stats: {
        ...stats,
        rateLimitActive: rateLimitMap.size > 0,
        service: 'email'
      }
    });
  } catch (error) {
    console.error('Erreur stats email:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération des statistiques'
    });
  }
};

const testEmailConnection = async (req, res) => {
  try {
    const result = await emailService.testConnection();
    res.status(200).json(result);
  } catch (error) {
    console.error('Erreur test email:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur lors du test de connexion email'
    });
  }
};

module.exports = {
  sendPasswordResetEmail,
  resetPasswordWithEmail,
  verifyResetToken,
  getEmailStats,
  testEmailConnection
};