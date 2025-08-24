const User = require('../models/User');
const VerificationCode = require('../models/VerificationCode');
const smsService = require('../services/smsService');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

/**
 * Envoyer un code de vérification pour un nouveau numéro
 */
const sendPhoneVerification = async (req, res) => {
  try {
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({ message: 'Numéro de téléphone requis' });
    }

    // Normaliser le numéro
    const normalizedPhone = smsService.normalizePhoneNumber(phone);
    
    if (!smsService.validateBurkinabePhone(normalizedPhone)) {
      return res.status(400).json({ message: 'Numéro de téléphone burkinabè invalide' });
    }

    // Vérifier si l'utilisateur existe déjà
    const existingUser = await User.findOne({ phone: normalizedPhone });
    if (existingUser && existingUser.isVerified) {
      return res.status(400).json({ message: 'Ce numéro est déjà vérifié et utilisé' });
    }

    // Créer un code de vérification
    const verificationCode = await VerificationCode.createCode({
      phone: normalizedPhone,
      type: 'phone_verification',
      userId: existingUser?._id || null,
      durationMinutes: 10
    });

    // Envoyer le SMS
    try {
      const smsResult = await smsService.sendVerificationCode(
        normalizedPhone, 
        verificationCode.code, 
        'verification'
      );
      
      // Mettre à jour le statut SMS
      await verificationCode.updateSMSStatus(
        smsResult.provider, 
        smsResult.messageId, 
        'sent'
      );

      res.json({
        message: 'Code de vérification envoyé',
        phone: normalizedPhone,
        expiresIn: 10, // minutes
        // En mode développement, renvoyer le code pour les tests
        ...(process.env.NODE_ENV === 'development' && { 
          code: verificationCode.code,
          devMode: true 
        })
      });

    } catch (smsError) {
      console.error('Erreur envoi SMS:', smsError);
      
      // Marquer le code comme inutilisable
      await VerificationCode.findByIdAndUpdate(verificationCode._id, { isUsed: true });
      
      res.status(500).json({ 
        message: 'Impossible d\'envoyer le SMS. Veuillez réessayer plus tard.',
        error: process.env.NODE_ENV === 'development' ? smsError.message : undefined
      });
    }

  } catch (error) {
    console.error('Erreur sendPhoneVerification:', error);
    res.status(500).json({ message: 'Erreur serveur lors de l\'envoi du code' });
  }
};

/**
 * Vérifier le code de vérification de téléphone
 */
const verifyPhoneCode = async (req, res) => {
  try {
    const { phone, code } = req.body;

    if (!phone || !code) {
      return res.status(400).json({ message: 'Numéro de téléphone et code requis' });
    }

    const normalizedPhone = smsService.normalizePhoneNumber(phone);

    // Vérifier le code
    const verification = await VerificationCode.verifyCode(
      normalizedPhone, 
      code, 
      'phone_verification'
    );

    if (!verification.success) {
      return res.status(400).json({ message: verification.error });
    }

    // Marquer le code comme utilisé
    await VerificationCode.markAsUsed(verification.verificationCode._id);

    // Si l'utilisateur existe, le marquer comme vérifié
    if (verification.verificationCode.userId) {
      await User.findByIdAndUpdate(
        verification.verificationCode.userId,
        { isVerified: true }
      );
    }

    res.json({
      message: 'Numéro de téléphone vérifié avec succès',
      phone: normalizedPhone,
      verified: true
    });

  } catch (error) {
    console.error('Erreur verifyPhoneCode:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la vérification' });
  }
};

/**
 * Envoyer un code de réinitialisation de mot de passe
 */
const sendPasswordResetCode = async (req, res) => {
  try {
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({ message: 'Numéro de téléphone requis' });
    }

    const normalizedPhone = smsService.normalizePhoneNumber(phone);
    
    // Vérifier que l'utilisateur existe
    const user = await User.findOne({ phone: normalizedPhone });
    if (!user) {
      return res.status(404).json({ message: 'Aucun compte trouvé avec ce numéro' });
    }

    // Créer un code de réinitialisation
    const verificationCode = await VerificationCode.createCode({
      phone: normalizedPhone,
      type: 'password_reset',
      userId: user._id,
      durationMinutes: 10
    });

    // Envoyer le SMS
    try {
      const smsResult = await smsService.sendVerificationCode(
        normalizedPhone, 
        verificationCode.code, 
        'password_reset'
      );
      
      await verificationCode.updateSMSStatus(
        smsResult.provider, 
        smsResult.messageId, 
        'sent'
      );

      res.json({
        message: 'Code de réinitialisation envoyé',
        phone: normalizedPhone,
        expiresIn: 10,
        // En mode développement
        ...(process.env.NODE_ENV === 'development' && { 
          code: verificationCode.code,
          devMode: true 
        })
      });

    } catch (smsError) {
      console.error('Erreur envoi SMS reset:', smsError);
      await VerificationCode.findByIdAndUpdate(verificationCode._id, { isUsed: true });
      
      res.status(500).json({ 
        message: 'Impossible d\'envoyer le SMS. Veuillez réessayer plus tard.' 
      });
    }

  } catch (error) {
    console.error('Erreur sendPasswordResetCode:', error);
    res.status(500).json({ message: 'Erreur serveur lors de l\'envoi du code' });
  }
};

/**
 * Réinitialiser le mot de passe avec le code
 */
const resetPasswordWithCode = async (req, res) => {
  try {
    const { phone, code, newPassword } = req.body;

    if (!phone || !code || !newPassword) {
      return res.status(400).json({ message: 'Numéro, code et nouveau mot de passe requis' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Le mot de passe doit contenir au moins 6 caractères' });
    }

    const normalizedPhone = smsService.normalizePhoneNumber(phone);

    // Vérifier le code
    const verification = await VerificationCode.verifyCode(
      normalizedPhone, 
      code, 
      'password_reset'
    );

    if (!verification.success) {
      return res.status(400).json({ message: verification.error });
    }

    // Trouver l'utilisateur
    const user = await User.findById(verification.verificationCode.userId);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur introuvable' });
    }

    // Mettre à jour le mot de passe
    user.password = newPassword; // Le middleware de hachage s'exécutera automatiquement
    await user.save();

    // Marquer le code comme utilisé
    await VerificationCode.markAsUsed(verification.verificationCode._id);

    // Générer un nouveau token
    const token = generateToken(user._id);

    res.json({
      message: 'Mot de passe réinitialisé avec succès',
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      },
      token
    });

  } catch (error) {
    console.error('Erreur resetPasswordWithCode:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la réinitialisation' });
  }
};

/**
 * Renvoyer un code de vérification
 */
const resendVerificationCode = async (req, res) => {
  try {
    const { phone, type = 'phone_verification' } = req.body;

    if (!phone) {
      return res.status(400).json({ message: 'Numéro de téléphone requis' });
    }

    const normalizedPhone = smsService.normalizePhoneNumber(phone);

    // Vérifier qu'il n'y a pas eu trop de demandes récentes
    const recentCodes = await VerificationCode.find({
      phone: normalizedPhone,
      type,
      createdAt: { $gt: new Date(Date.now() - 2 * 60 * 1000) } // 2 minutes
    });

    if (recentCodes.length >= 3) {
      return res.status(429).json({ 
        message: 'Trop de demandes. Attendez 2 minutes avant de renvoyer un code.' 
      });
    }

    // Récupérer l'utilisateur si nécessaire
    let userId = null;
    if (type === 'password_reset') {
      const user = await User.findOne({ phone: normalizedPhone });
      if (!user) {
        return res.status(404).json({ message: 'Aucun compte trouvé avec ce numéro' });
      }
      userId = user._id;
    }

    // Créer un nouveau code
    const verificationCode = await VerificationCode.createCode({
      phone: normalizedPhone,
      type,
      userId,
      durationMinutes: 10
    });

    // Envoyer le SMS
    try {
      const smsResult = await smsService.sendVerificationCode(
        normalizedPhone, 
        verificationCode.code, 
        type === 'password_reset' ? 'password_reset' : 'verification'
      );
      
      await verificationCode.updateSMSStatus(
        smsResult.provider, 
        smsResult.messageId, 
        'sent'
      );

      res.json({
        message: 'Nouveau code envoyé',
        phone: normalizedPhone,
        expiresIn: 10,
        ...(process.env.NODE_ENV === 'development' && { 
          code: verificationCode.code,
          devMode: true 
        })
      });

    } catch (smsError) {
      console.error('Erreur renvoi SMS:', smsError);
      await VerificationCode.findByIdAndUpdate(verificationCode._id, { isUsed: true });
      
      res.status(500).json({ 
        message: 'Impossible d\'envoyer le SMS. Veuillez réessayer plus tard.' 
      });
    }

  } catch (error) {
    console.error('Erreur resendVerificationCode:', error);
    res.status(500).json({ message: 'Erreur serveur lors du renvoi du code' });
  }
};

/**
 * Obtenir les statistiques SMS (admin only)
 */
const getSMSStats = async (req, res) => {
  try {
    // Vérifier que l'utilisateur est admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Accès refusé' });
    }

    const stats = await VerificationCode.getStats();
    const recentCodes = await VerificationCode.countDocuments({
      createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } // 24h
    });

    res.json({
      stats,
      recentCodes,
      timestamp: new Date()
    });

  } catch (error) {
    console.error('Erreur getSMSStats:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la récupération des statistiques' });
  }
};

module.exports = {
  sendPhoneVerification,
  verifyPhoneCode,
  sendPasswordResetCode,
  resetPasswordWithCode,
  resendVerificationCode,
  getSMSStats
};