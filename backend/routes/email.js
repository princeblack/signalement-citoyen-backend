const express = require('express');
const router = express.Router();
const {
  sendPasswordResetEmail,
  resetPasswordWithEmail,
  verifyResetToken,
  getEmailStats,
  testEmailConnection
} = require('../controllers/emailController');

// Route pour envoyer un email de réinitialisation de mot de passe
router.post('/send-password-reset', sendPasswordResetEmail);

// Route pour réinitialiser le mot de passe avec le token reçu par email
router.post('/reset-password', resetPasswordWithEmail);

// Route pour vérifier la validité d'un token de réinitialisation
router.get('/verify-reset-token', verifyResetToken);

// Route pour obtenir les statistiques des emails (admin)
router.get('/stats', getEmailStats);

// Route pour tester la connexion email (dev/admin)
router.get('/test-connection', testEmailConnection);

module.exports = router;