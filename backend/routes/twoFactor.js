const express = require('express');
const router = express.Router();
const {
  generateTwoFactorSecret,
  enableTwoFactor,
  verifyTwoFactorToken,
  disableTwoFactor,
  regenerateBackupCodes,
  getTwoFactorStatus
} = require('../controllers/twoFactorController');
const { authMiddleware } = require('../middleware/auth');

// Routes protégées pour la gestion 2FA
router.get('/status', authMiddleware, getTwoFactorStatus);
router.post('/generate-secret', authMiddleware, generateTwoFactorSecret);
router.post('/enable', authMiddleware, enableTwoFactor);
router.post('/disable', authMiddleware, disableTwoFactor);
router.post('/regenerate-backup-codes', authMiddleware, regenerateBackupCodes);

// Route publique pour vérification pendant le login
router.post('/verify', verifyTwoFactorToken);

module.exports = router;