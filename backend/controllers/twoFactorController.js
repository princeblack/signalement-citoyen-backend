const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const crypto = require('crypto');
const User = require('../models/User');

// Générer un secret pour 2FA
const generateTwoFactorSecret = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    // Vérifier si 2FA est déjà activé
    if (user.twoFactorAuth.enabled) {
      return res.status(400).json({ 
        message: 'L\'authentification à 2 facteurs est déjà activée' 
      });
    }

    // Générer un secret temporaire
    const secret = speakeasy.generateSecret({
      name: `SignaleApp (${user.email || user.phone})`,
      issuer: 'SignaleApp',
      length: 32
    });

    // Générer le QR code
    const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

    // Sauvegarder le secret temporaire (pas encore activé)
    user.twoFactorAuth.secret = secret.base32;
    await user.save();

    res.json({
      message: 'Secret 2FA généré avec succès',
      secret: secret.base32,
      qrCode: qrCodeUrl,
      manualEntryKey: secret.base32
    });

  } catch (error) {
    console.error('Erreur génération secret 2FA:', error);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la génération du secret 2FA' 
    });
  }
};

// Vérifier le code et activer 2FA
const enableTwoFactor = async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ 
        message: 'Code de vérification requis' 
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    if (!user.twoFactorAuth.secret) {
      return res.status(400).json({ 
        message: 'Aucun secret 2FA trouvé. Veuillez générer un nouveau secret.' 
      });
    }

    // Vérifier le token
    const verified = speakeasy.totp.verify({
      secret: user.twoFactorAuth.secret,
      encoding: 'base32',
      token: token,
      window: 2
    });

    if (!verified) {
      return res.status(400).json({ 
        message: 'Code de vérification invalide' 
      });
    }

    // Générer des codes de récupération
    const backupCodes = [];
    for (let i = 0; i < 10; i++) {
      const code = crypto.randomBytes(4).toString('hex').toUpperCase();
      backupCodes.push({
        code: code,
        used: false
      });
    }

    // Activer 2FA
    user.twoFactorAuth.enabled = true;
    user.twoFactorAuth.backupCodes = backupCodes;
    user.twoFactorAuth.enabledAt = new Date();
    await user.save();

    res.json({
      message: '2FA activé avec succès',
      backupCodes: backupCodes.map(bc => bc.code),
      enabled: true
    });

  } catch (error) {
    console.error('Erreur activation 2FA:', error);
    res.status(500).json({ 
      message: 'Erreur serveur lors de l\'activation 2FA' 
    });
  }
};

// Vérifier un token 2FA
const verifyTwoFactorToken = async (req, res) => {
  try {
    const { token, userId } = req.body;

    if (!token || !userId) {
      return res.status(400).json({ 
        message: 'Code de vérification et ID utilisateur requis' 
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    if (!user.twoFactorAuth.enabled) {
      return res.status(400).json({ 
        message: '2FA non activé pour cet utilisateur' 
      });
    }

    let isValid = false;

    // Vérifier si c'est un code TOTP
    if (token.length === 6 && /^\d+$/.test(token)) {
      isValid = speakeasy.totp.verify({
        secret: user.twoFactorAuth.secret,
        encoding: 'base32',
        token: token,
        window: 2
      });
    } 
    // Vérifier si c'est un code de récupération
    else if (token.length === 8) {
      const backupCode = user.twoFactorAuth.backupCodes.find(
        bc => bc.code === token.toUpperCase() && !bc.used
      );
      
      if (backupCode) {
        backupCode.used = true;
        backupCode.usedAt = new Date();
        await user.save();
        isValid = true;
      }
    }

    if (!isValid) {
      return res.status(400).json({ 
        message: 'Code de vérification invalide' 
      });
    }

    res.json({
      message: 'Code vérifié avec succès',
      verified: true
    });

  } catch (error) {
    console.error('Erreur vérification token 2FA:', error);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la vérification 2FA' 
    });
  }
};

// Désactiver 2FA
const disableTwoFactor = async (req, res) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return res.status(400).json({ 
        message: 'Code 2FA et mot de passe requis' 
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    if (!user.twoFactorAuth.enabled) {
      return res.status(400).json({ 
        message: '2FA n\'est pas activé' 
      });
    }

    // Vérifier le mot de passe
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(400).json({ 
        message: 'Mot de passe incorrect' 
      });
    }

    // Vérifier le token 2FA
    let isValidToken = false;

    if (token.length === 6 && /^\d+$/.test(token)) {
      isValidToken = speakeasy.totp.verify({
        secret: user.twoFactorAuth.secret,
        encoding: 'base32',
        token: token,
        window: 2
      });
    } else if (token.length === 8) {
      const backupCode = user.twoFactorAuth.backupCodes.find(
        bc => bc.code === token.toUpperCase() && !bc.used
      );
      isValidToken = !!backupCode;
    }

    if (!isValidToken) {
      return res.status(400).json({ 
        message: 'Code 2FA invalide' 
      });
    }

    // Désactiver 2FA
    user.twoFactorAuth.enabled = false;
    user.twoFactorAuth.secret = null;
    user.twoFactorAuth.backupCodes = [];
    user.twoFactorAuth.enabledAt = null;
    await user.save();

    res.json({
      message: '2FA désactivé avec succès',
      enabled: false
    });

  } catch (error) {
    console.error('Erreur désactivation 2FA:', error);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la désactivation 2FA' 
    });
  }
};

// Régénérer les codes de récupération
const regenerateBackupCodes = async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ 
        message: 'Code 2FA requis' 
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    if (!user.twoFactorAuth.enabled) {
      return res.status(400).json({ 
        message: '2FA n\'est pas activé' 
      });
    }

    // Vérifier le token 2FA
    const isValidToken = speakeasy.totp.verify({
      secret: user.twoFactorAuth.secret,
      encoding: 'base32',
      token: token,
      window: 2
    });

    if (!isValidToken) {
      return res.status(400).json({ 
        message: 'Code 2FA invalide' 
      });
    }

    // Générer de nouveaux codes de récupération
    const backupCodes = [];
    for (let i = 0; i < 10; i++) {
      const code = crypto.randomBytes(4).toString('hex').toUpperCase();
      backupCodes.push({
        code: code,
        used: false
      });
    }

    user.twoFactorAuth.backupCodes = backupCodes;
    await user.save();

    res.json({
      message: 'Codes de récupération régénérés avec succès',
      backupCodes: backupCodes.map(bc => bc.code)
    });

  } catch (error) {
    console.error('Erreur régénération codes backup:', error);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la régénération des codes' 
    });
  }
};

// Obtenir le statut 2FA
const getTwoFactorStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    res.json({
      enabled: user.twoFactorAuth.enabled,
      enabledAt: user.twoFactorAuth.enabledAt,
      backupCodesRemaining: user.twoFactorAuth.backupCodes.filter(bc => !bc.used).length
    });

  } catch (error) {
    console.error('Erreur récupération statut 2FA:', error);
    res.status(500).json({ 
      message: 'Erreur serveur' 
    });
  }
};

module.exports = {
  generateTwoFactorSecret,
  enableTwoFactor,
  verifyTwoFactorToken,
  disableTwoFactor,
  regenerateBackupCodes,
  getTwoFactorStatus
};