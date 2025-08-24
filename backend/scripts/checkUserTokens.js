const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

const checkUserTokens = async () => {
  try {
    // Connexion à MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/signalement-citoyen');
    console.log('Connexion à MongoDB réussie');

    // Trouver l'utilisateur
    const userEmail = 'job@mahamadicongo.com'; // Remplacez par l'email de l'utilisateur mobile
    const user = await User.findOne({ email: userEmail });
    
    if (!user) {
      console.log('❌ Utilisateur non trouvé:', userEmail);
      return;
    }

    console.log('👤 Utilisateur trouvé:', {
      id: user._id,
      email: user.email,
      role: user.role,
      notificationsEnabled: user.preferences?.notifications,
      fcmTokensCount: user.fcmTokens?.length || 0,
      fcmTokens: user.fcmTokens || []
    });

    // Afficher les tokens FCM
    if (user.fcmTokens && user.fcmTokens.length > 0) {
      console.log('📱 Tokens FCM enregistrés:');
      user.fcmTokens.forEach((tokenObj, index) => {
        console.log(`${index + 1}. ${tokenObj.token.substring(0, 50)}... (Créé: ${tokenObj.createdAt || 'N/A'}, Platform: ${tokenObj.platform})`);
      });
    } else {
      console.log('❌ Aucun token FCM enregistré pour cet utilisateur');
      console.log('💡 L\'utilisateur doit se connecter depuis l\'app mobile pour enregistrer un token');
    }

  } catch (error) {
    console.error('Erreur:', error);
  } finally {
    await mongoose.connection.close();
    console.log('Connexion fermée');
    process.exit(0);
  }
};

checkUserTokens();