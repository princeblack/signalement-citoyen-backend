const admin = require('firebase-admin');

// Initialize Firebase Admin SDK
// Note: Pour la production, utilisez un fichier de clé de service JSON
// Pour le développement, nous utiliserons les variables d'environnement
let app;

try {
  if (!admin.apps.length) {
    // Configuration avec variables d'environnement ou service account
    if (process.env.FIREBASE_PRIVATE_KEY && process.env.FIREBASE_CLIENT_EMAIL) {
      // Configuration avec variables d'environnement
      app = admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        }),
        projectId: process.env.FIREBASE_PROJECT_ID
      });
    } else {
      // Configuration avec service account key file (décommentez si vous utilisez un fichier JSON)
      // app = admin.initializeApp({
      //   credential: admin.credential.cert('./path/to/serviceAccountKey.json'),
      //   projectId: process.env.FIREBASE_PROJECT_ID || 'signalement-incivisme'
      // });
      
      // Fallback pour le développement
      app = admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: process.env.FIREBASE_PROJECT_ID || 'signalement-incivisme'
      });
    }
  } else {
    app = admin.app();
  }
  console.log('Firebase Admin SDK initialisé avec succès');
} catch (error) {
  console.warn('Firebase Admin SDK not initialized:', error.message);
  console.warn('Notifications push ne seront pas disponibles');
}

class FirebaseService {
  
  /**
   * Envoyer une notification à un token spécifique
   */
  async sendNotificationToToken(token, notification, data = {}) {
    if (!app) {
      console.warn('Firebase non configuré - notification ignorée');
      return null;
    }

    try {
      const message = {
        token,
        notification: {
          title: notification.title,
          body: notification.body,
          ...(notification.imageUrl && { imageUrl: notification.imageUrl })
        },
        data: {
          ...data,
          timestamp: Date.now().toString()
        },
        android: {
          notification: {
            channelId: 'signalement_notifications',
            priority: 'high',
            defaultSound: true,
            defaultVibrateTimings: true
          }
        },
        apns: {
          payload: {
            aps: {
              alert: {
                title: notification.title,
                body: notification.body
              },
              sound: 'default',
              badge: 1
            }
          }
        }
      };

      const response = await admin.messaging().send(message);
      console.log('Notification envoyée avec succès:', response);
      return response;
    } catch (error) {
      console.error('Erreur envoi notification:', error);
      
      // Si le token est invalide, on peut le signaler pour nettoyage
      if (error.code === 'messaging/registration-token-not-registered' ||
          error.code === 'messaging/invalid-registration-token') {
        return { error: 'INVALID_TOKEN', token };
      }
      
      throw error;
    }
  }

  /**
   * Envoyer une notification à plusieurs tokens
   */
  async sendNotificationToTokens(tokens, notification, data = {}) {
    console.log('🔥 FirebaseService.sendNotificationToTokens appelé:', {
      firebaseConfigured: !!app,
      tokensCount: tokens?.length || 0,
      notification,
      data
    });
    
    if (!app || !tokens || tokens.length === 0) {
      console.warn('Firebase non configuré ou aucun token - notifications ignorées');
      return [];
    }

    try {
      const message = {
        tokens,
        notification: {
          title: notification.title,
          body: notification.body,
          ...(notification.imageUrl && { imageUrl: notification.imageUrl })
        },
        data: {
          ...data,
          timestamp: Date.now().toString()
        },
        android: {
          notification: {
            channelId: 'signalement_notifications',
            priority: 'high',
            defaultSound: true,
            defaultVibrateTimings: true
          }
        },
        apns: {
          payload: {
            aps: {
              alert: {
                title: notification.title,
                body: notification.body
              },
              sound: 'default',
              badge: 1
            }
          }
        }
      };

      console.log('📤 Message Firebase prêt à envoyer:', JSON.stringify(message, null, 2));
      
      const response = await admin.messaging().sendEachForMulticast(message);
      console.log(`✅ Notifications envoyées: ${response.successCount}/${tokens.length}`);
      
      if (response.failureCount > 0) {
        console.log('❌ Échecs détaillés:', response.responses.map((resp, index) => ({
          token: tokens[index].substring(0, 20) + '...',
          success: resp.success,
          error: resp.error?.message
        })));
      }
      
      return response;
    } catch (error) {
      console.error('Erreur envoi notifications multiples:', error);
      throw error;
    }
  }

  /**
   * Notifications prédéfinies pour différents événements
   */
  createNotificationTemplates() {
    return {
      reportStatusChanged: (reportTitle, newStatus) => ({
        title: 'Mise à jour de votre signalement',
        body: `"${reportTitle}" est maintenant: ${this.getStatusText(newStatus)}`
      }),

      reportAssigned: (reportTitle, service) => ({
        title: 'Signalement assigné',
        body: `"${reportTitle}" a été assigné ${service ? `au service ${service}` : 'à un agent'}`
      }),

      reportResolved: (reportTitle) => ({
        title: 'Signalement résolu ✅',
        body: `"${reportTitle}" a été résolu avec succès`
      }),

      nearbyReportCreated: (category, distance) => ({
        title: 'Nouveau signalement à proximité',
        body: `Un incident de type "${category}" a été signalé à ${distance}m de votre position`
      }),

      pointsAwarded: (points, badge) => ({
        title: 'Points gagnés! 🎉',
        body: `Vous avez gagné ${points} points${badge ? ` et obtenu le badge "${badge}"` : ''}`
      })
    };
  }

  getStatusText(status) {
    const statusMap = {
      'pending': 'en attente',
      'assigned': 'assigné',
      'in_progress': 'en cours de traitement',
      'resolved': 'résolu',
      'rejected': 'rejeté'
    };
    return statusMap[status] || status;
  }

  /**
   * Vérifier si Firebase est configuré
   */
  isConfigured() {
    return !!app;
  }
}

module.exports = new FirebaseService();