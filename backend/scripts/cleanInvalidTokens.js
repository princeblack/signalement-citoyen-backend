const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

const cleanInvalidTokens = async () => {
  try {
    // Connexion à MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/signalement-citoyen');
    console.log('Connexion à MongoDB réussie');

    // Trouver tous les utilisateurs avec des tokens FCM
    const usersWithTokens = await User.find({ 
      fcmTokens: { $exists: true, $ne: [] } 
    });

    console.log(`Trouvé ${usersWithTokens.length} utilisateurs avec des tokens FCM`);

    let totalCleaned = 0;

    for (const user of usersWithTokens) {
      console.log(`\n👤 Vérification utilisateur: ${user.email}`);
      console.log(`Tokens avant nettoyage: ${user.fcmTokens.length}`);

      // Filtrer les tokens invalides (longueur incorrecte, simulation, etc.)
      const validTokens = user.fcmTokens.filter(tokenObj => {
        const token = tokenObj.token;
        
        // Un vrai token FCM fait généralement entre 140-190 caractères
        // et ne commence pas par "simulation-token"
        const isValidLength = token.length >= 140 && token.length <= 200;
        const isNotSimulation = !token.startsWith('simulation-token');
        const isValidFormat = /^[a-zA-Z0-9_-]+$/.test(token);
        
        return isValidLength && isNotSimulation && isValidFormat;
      });

      if (validTokens.length !== user.fcmTokens.length) {
        const removedCount = user.fcmTokens.length - validTokens.length;
        console.log(`❌ Suppression de ${removedCount} tokens invalides`);
        
        user.fcmTokens = validTokens;
        await user.save();
        
        totalCleaned += removedCount;
        console.log(`✅ Tokens restants: ${validTokens.length}`);
      } else {
        console.log(`✅ Tous les tokens sont valides`);
      }
    }

    console.log(`\n🧹 Nettoyage terminé:`);
    console.log(`Total tokens invalides supprimés: ${totalCleaned}`);

  } catch (error) {
    console.error('Erreur:', error);
  } finally {
    await mongoose.connection.close();
    console.log('Connexion fermée');
    process.exit(0);
  }
};

cleanInvalidTokens();