const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

const createAdminUser = async () => {
  try {
    // Connexion à MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/signalement-citoyen');
    console.log('Connexion à MongoDB réussie');

    // Mettre à jour l'ancien email vers le nouveau
    const oldUser = await User.findOne({ email: 'contact@mahamadicongo' });
    if (oldUser) {
      console.log('Suppression de l\'ancien utilisateur...');
      await User.deleteOne({ email: 'contact@mahamadicongo' });
    }

    // Vérifier si l'utilisateur avec le nouvel email existe déjà
    const existingUser = await User.findOne({ email: 'contact@mahamadicongo.com' });
    if (existingUser) {
      console.log('Utilisateur existe déjà, mise à jour...');
      
      // Mettre à jour l'utilisateur existant
      existingUser.name = 'prince dmc';
      existingUser.password = '123456'; // Sera hashé automatiquement par le middleware
      existingUser.role = 'admin';
      existingUser.isVerified = true;
      
      await existingUser.save();
      console.log('Utilisateur admin mis à jour avec succès:');
    } else {
      // Créer un nouvel utilisateur admin
      const adminUser = new User({
        email: 'contact@mahamadicongo.com',
        password: '123456', // Sera hashé automatiquement par le middleware
        name: 'prince dmc',
        role: 'admin',
        isVerified: true,
        preferences: {
          language: 'fr',
          notifications: true
        }
      });

      await adminUser.save();
      console.log('Utilisateur admin créé avec succès:');
    }

    const user = await User.findOne({ email: 'contact@mahamadicongo.com' }).select('-password');
    console.log(user);

  } catch (error) {
    console.error('Erreur lors de la création de l\'utilisateur admin:', error);
  } finally {
    await mongoose.connection.close();
    console.log('Connexion fermée');
    process.exit(0);
  }
};

createAdminUser();