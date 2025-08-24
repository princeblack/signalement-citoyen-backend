const mongoose = require('mongoose');
require('dotenv').config();

// Connecter à MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/signalement-citoyen')
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// Importer le modèle User
const User = require('../models/User');

const migrateBadges = async () => {
  try {
    console.log('🔄 Début de la migration des badges...');
    
    // Récupérer tous les utilisateurs
    const users = await User.find({});
    console.log(`📊 ${users.length} utilisateurs trouvés`);
    
    let updatedCount = 0;
    
    for (const user of users) {
      const oldBadge = user.badge;
      
      // Recalculer le badge basé sur les points
      user.updateBadge();
      
      // Vérifier si le badge a changé
      if (oldBadge !== user.badge) {
        await user.save();
        console.log(`✅ ${user.name} (${user.email}): ${user.points} pts - ${oldBadge} → ${user.badge}`);
        updatedCount++;
      } else {
        console.log(`✓ ${user.name} (${user.email}): ${user.points} pts - ${user.badge} (déjà correct)`);
      }
    }
    
    console.log(`\n🎉 Migration terminée !`);
    console.log(`📈 ${updatedCount} utilisateurs mis à jour sur ${users.length}`);
    
    // Afficher le résumé par badge
    const badgeCount = await User.aggregate([
      {
        $group: {
          _id: '$badge',
          count: { $sum: 1 },
          avgPoints: { $avg: '$points' }
        }
      },
      { $sort: { avgPoints: 1 } }
    ]);
    
    console.log('\n📊 Répartition des badges après migration:');
    badgeCount.forEach(badge => {
      console.log(`${badge._id}: ${badge.count} utilisateurs (moyenne: ${Math.round(badge.avgPoints)} pts)`);
    });
    
  } catch (error) {
    console.error('❌ Erreur lors de la migration:', error);
  } finally {
    mongoose.connection.close();
    console.log('\n🔌 Connexion fermée');
  }
};

// Exécuter la migration
migrateBadges();