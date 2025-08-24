const express = require('express');
const router = express.Router();
const smsController = require('../controllers/smsController');
const { authMiddleware } = require('../middleware/auth');
const rateLimit = require('express-rate-limit');

// Rate limiting pour les SMS
const smsRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Max 5 SMS par 15 minutes par IP
  message: {
    message: 'Trop de demandes de SMS. Réessayez dans 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const resendRateLimit = rateLimit({
  windowMs: 2 * 60 * 1000, // 2 minutes
  max: 3, // Max 3 renvois par 2 minutes par IP
  message: {
    message: 'Trop de demandes de renvoi. Attendez 2 minutes.'
  }
});

const verificationRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Max 10 tentatives de vérification par 15 minutes par IP
  message: {
    message: 'Trop de tentatives de vérification. Réessayez dans 15 minutes.'
  }
});

/**
 * @route   POST /api/sms/send-verification
 * @desc    Envoyer un code de vérification pour un nouveau numéro
 * @access  Public
 */
router.post('/send-verification', smsRateLimit, smsController.sendPhoneVerification);

/**
 * @route   POST /api/sms/verify-phone
 * @desc    Vérifier le code de vérification de téléphone
 * @access  Public
 */
router.post('/verify-phone', verificationRateLimit, smsController.verifyPhoneCode);

/**
 * @route   POST /api/sms/send-password-reset
 * @desc    Envoyer un code de réinitialisation de mot de passe
 * @access  Public
 */
router.post('/send-password-reset', smsRateLimit, smsController.sendPasswordResetCode);

/**
 * @route   POST /api/sms/reset-password
 * @desc    Réinitialiser le mot de passe avec le code SMS
 * @access  Public
 */
router.post('/reset-password', verificationRateLimit, smsController.resetPasswordWithCode);

/**
 * @route   POST /api/sms/resend-code
 * @desc    Renvoyer un code de vérification
 * @access  Public
 */
router.post('/resend-code', resendRateLimit, smsController.resendVerificationCode);

/**
 * @route   GET /api/sms/stats
 * @desc    Obtenir les statistiques SMS (admin uniquement)
 * @access  Private (Admin)
 */
router.get('/stats', authMiddleware, smsController.getSMSStats);

module.exports = router;