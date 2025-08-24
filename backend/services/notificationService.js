const User = require('../models/User');
const firebaseService = require('./firebaseService');

class NotificationService {
  
  /**
   * Envoyer une notification pour changement de statut de signalement
   */
  async notifyReportStatusChange(reportId, reportTitle, newStatus, reporterUserId) {
    try {
      console.log('🔔 NotificationService.notifyReportStatusChange démarré:', {
        reportId,
        reportTitle,
        newStatus,
        reporterUserId
      });
      
      if (!reporterUserId) {
        console.log('❌ Pas de reporterUserId, notification annulée');
        return;
      }

      const user = await User.findById(reporterUserId);
      console.log('👤 Utilisateur trouvé:', {
        userExists: !!user,
        userId: user?._id,
        email: user?.email,
        notificationsEnabled: user?.preferences?.notifications
      });
      
      if (!user || !user.preferences.notifications) {
        console.log('❌ Utilisateur introuvable ou notifications désactivées');
        return;
      }

      const tokens = user.getActiveFCMTokens();
      console.log('📱 Tokens FCM actifs:', {
        tokensCount: tokens.length,
        tokens: tokens.map(t => t.substring(0, 20) + '...')
      });
      
      if (tokens.length === 0) {
        console.log('❌ Aucun token FCM actif, notification annulée');
        console.log('💡 L\'utilisateur doit utiliser un build EAS pour recevoir des vraies notifications push');
        console.log('📱 Avec Expo Go, seules les notifications locales sont possibles');
        return;
      }

      const templates = firebaseService.createNotificationTemplates();
      const notification = templates.reportStatusChanged(reportTitle, newStatus);
      
      const data = {
        type: 'report_status_changed',
        reportId: reportId.toString(),
        newStatus,
        userId: reporterUserId.toString()
      };

      console.log('📤 Envoi notification:', { notification, data });
      await firebaseService.sendNotificationToTokens(tokens, notification, data);
      console.log('✅ Notification envoyée avec succès');
      console.log(`Notification changement statut envoyée à ${user.email} pour signalement: ${reportTitle}`);
    } catch (error) {
      console.error('❌ Erreur notification changement statut:', error);
    }
  }

  /**
   * Envoyer une notification pour assignation de signalement
   */
  async notifyReportAssigned(reportId, reportTitle, service, reporterUserId) {
    try {
      if (!reporterUserId) return;

      const user = await User.findById(reporterUserId);
      if (!user || !user.preferences.notifications) return;

      const tokens = user.getActiveFCMTokens();
      if (tokens.length === 0) return;

      const templates = firebaseService.createNotificationTemplates();
      const notification = templates.reportAssigned(reportTitle, service);
      
      const data = {
        type: 'report_assigned',
        reportId: reportId.toString(),
        service: service || '',
        userId: reporterUserId.toString()
      };

      await firebaseService.sendNotificationToTokens(tokens, notification, data);
      console.log(`Notification assignation envoyée à ${user.email} pour signalement: ${reportTitle}`);
    } catch (error) {
      console.error('Erreur notification assignation:', error);
    }
  }

  /**
   * Envoyer une notification pour résolution de signalement
   */
  async notifyReportResolved(reportId, reportTitle, reporterUserId) {
    try {
      if (!reporterUserId) return;

      const user = await User.findById(reporterUserId);
      if (!user || !user.preferences.notifications) return;

      const tokens = user.getActiveFCMTokens();
      if (tokens.length === 0) return;

      const templates = firebaseService.createNotificationTemplates();
      const notification = templates.reportResolved(reportTitle);
      
      const data = {
        type: 'report_resolved',
        reportId: reportId.toString(),
        userId: reporterUserId.toString()
      };

      await firebaseService.sendNotificationToTokens(tokens, notification, data);
      console.log(`Notification résolution envoyée à ${user.email} pour signalement: ${reportTitle}`);
    } catch (error) {
      console.error('Erreur notification résolution:', error);
    }
  }

  /**
   * Envoyer une notification pour points gagnés
   */
  async notifyPointsAwarded(userId, points, newBadge = null) {
    try {
      const user = await User.findById(userId);
      if (!user || !user.preferences.notifications) return;

      const tokens = user.getActiveFCMTokens();
      if (tokens.length === 0) return;

      const templates = firebaseService.createNotificationTemplates();
      const notification = templates.pointsAwarded(points, newBadge);
      
      const data = {
        type: 'points_awarded',
        points: points.toString(),
        newBadge: newBadge || '',
        userId: userId.toString()
      };

      await firebaseService.sendNotificationToTokens(tokens, notification, data);
      console.log(`Notification points envoyée à ${user.email}: +${points} points`);
    } catch (error) {
      console.error('Erreur notification points:', error);
    }
  }

  /**
   * Envoyer des notifications pour nouveau signalement à proximité
   */
  async notifyNearbyUsers(reportLocation, category, reportId, excludeUserId = null) {
    try {
      // Rechercher les utilisateurs dans un rayon de 1km qui ont activé les notifications
      const nearbyUsers = await User.find({
        'preferences.notifications': true,
        'fcmTokens.isActive': true,
        ...(excludeUserId && { _id: { $ne: excludeUserId } }),
        'location.latitude': { $exists: true },
        'location.longitude': { $exists: true }
      });

      if (nearbyUsers.length === 0) return;

      const templates = firebaseService.createNotificationTemplates();
      
      // Calculer la distance et envoyer les notifications
      for (const user of nearbyUsers) {
        if (!user.location.latitude || !user.location.longitude) continue;

        const distance = this.calculateDistance(
          reportLocation.coordinates[1], // latitude
          reportLocation.coordinates[0], // longitude
          user.location.latitude,
          user.location.longitude
        );

        // Notifier si dans un rayon de 1km
        if (distance <= 1000) {
          const tokens = user.getActiveFCMTokens();
          if (tokens.length === 0) continue;

          const notification = templates.nearbyReportCreated(
            this.getCategoryText(category), 
            Math.round(distance)
          );
          
          const data = {
            type: 'nearby_report_created',
            reportId: reportId.toString(),
            category,
            distance: distance.toString(),
            userId: user._id.toString()
          };

          await firebaseService.sendNotificationToTokens(tokens, notification, data);
        }
      }

      console.log(`Notifications proximité envoyées pour signalement ${category}`);
    } catch (error) {
      console.error('Erreur notifications proximité:', error);
    }
  }

  /**
   * Calculer la distance entre deux points (formule de Haversine)
   */
  calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Rayon de la Terre en mètres
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    return R * c;
  }

  getCategoryText(category) {
    const categoryMap = {
      'incivisme': 'Incivisme',
      'corruption': 'Corruption',
      'desordre': 'Désordre',
      'infractions': 'Infractions',
      'hygiene': 'Hygiène',
      'circulation': 'Circulation',
      'environnement': 'Environnement',
      'securite': 'Sécurité'
    };
    return categoryMap[category] || 'Autre';
  }

  /**
   * Nettoyer les tokens FCM invalides
   */
  async cleanupInvalidTokens(userId, invalidTokens) {
    try {
      const user = await User.findById(userId);
      if (!user) return;

      let updated = false;
      invalidTokens.forEach(token => {
        user.removeFCMToken(token);
        updated = true;
      });

      if (updated) {
        await user.save();
        console.log(`Nettoyage ${invalidTokens.length} tokens invalides pour ${user.email}`);
      }
    } catch (error) {
      console.error('Erreur nettoyage tokens:', error);
    }
  }
}

module.exports = new NotificationService();