const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const User = require('../models/User');
const firebaseService = require('../services/firebaseService');

/**
 * Enregistrer/Mettre à jour le token FCM de l'utilisateur
 */
router.post('/register-token', authMiddleware, async (req, res) => {
  try {
    const { token, deviceId, platform } = req.body;

    if (!token) {
      return res.status(400).json({ message: 'Token FCM requis' });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    // Ajouter le token FCM
    user.addFCMToken(token, deviceId, platform);
    await user.save();

    console.log(`Token FCM enregistré pour l'utilisateur ${user.email}:`, token.substring(0, 20) + '...');

    res.json({ 
      message: 'Token FCM enregistré avec succès',
      tokenRegistered: true 
    });
  } catch (error) {
    console.error('Erreur enregistrement token FCM:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

/**
 * Supprimer un token FCM
 */
router.post('/unregister-token', authMiddleware, async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ message: 'Token FCM requis' });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    // Supprimer le token FCM
    user.removeFCMToken(token);
    await user.save();

    res.json({ 
      message: 'Token FCM supprimé avec succès',
      tokenRemoved: true 
    });
  } catch (error) {
    console.error('Erreur suppression token FCM:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

/**
 * Tester l'envoi d'une notification (pour le développement)
 */
router.post('/test', authMiddleware, async (req, res) => {
  try {
    const { title, body } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    const tokens = user.getActiveFCMTokens();
    if (tokens.length === 0) {
      return res.status(400).json({ message: 'Aucun token FCM trouvé pour cet utilisateur' });
    }

    if (!firebaseService.isConfigured()) {
      return res.status(503).json({ message: 'Service de notifications non configuré' });
    }

    const notification = {
      title: title || 'Test de notification',
      body: body || 'Ceci est une notification de test'
    };

    const results = await Promise.all(
      tokens.map(token => 
        firebaseService.sendNotificationToToken(token, notification, {
          type: 'test',
          userId: user._id.toString()
        })
      )
    );

    res.json({ 
      message: 'Notifications de test envoyées',
      results: results.filter(r => r && !r.error).length,
      total: tokens.length
    });
  } catch (error) {
    console.error('Erreur test notification:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

/**
 * Obtenir le statut des notifications pour l'utilisateur
 */
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    const activeTokens = user.getActiveFCMTokens();

    res.json({
      notificationsEnabled: user.preferences.notifications,
      firebaseConfigured: firebaseService.isConfigured(),
      activeTokens: activeTokens.length,
      hasTokens: activeTokens.length > 0
    });
  } catch (error) {
    console.error('Erreur statut notifications:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

/**
 * Mettre à jour les préférences de notifications
 */
router.put('/preferences', authMiddleware, async (req, res) => {
  try {
    const { notifications } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    user.preferences.notifications = notifications;
    await user.save();

    res.json({ 
      message: 'Préférences mises à jour',
      notifications: user.preferences.notifications
    });
  } catch (error) {
    console.error('Erreur mise à jour préférences:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

module.exports = router;