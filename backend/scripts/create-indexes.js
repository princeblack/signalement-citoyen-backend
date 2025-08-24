const mongoose = require('mongoose');
require('dotenv').config();

const createIndexes = async () => {
  try {
    // Connexion à MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connecté');

    const db = mongoose.connection.db;
    const reportsCollection = db.collection('reports');

    // Supprimer les anciens index si ils existent
    try {
      await reportsCollection.dropIndex('location_2dsphere');
      console.log('Ancien index géospatial supprimé');
    } catch (error) {
      console.log('Aucun ancien index à supprimer:', error.message);
    }

    // Créer l'index géospatial 2dsphere
    const result = await reportsCollection.createIndex({ 
      "location": "2dsphere" 
    });
    console.log('Index géospatial créé:', result);

    // Créer les autres index utiles
    await reportsCollection.createIndex({ "status": 1 });
    console.log('Index sur status créé');

    await reportsCollection.createIndex({ "category": 1 });
    console.log('Index sur category créé');

    await reportsCollection.createIndex({ "createdAt": -1 });
    console.log('Index sur createdAt créé');

    await reportsCollection.createIndex({ 
      "status": 1, 
      "location": "2dsphere" 
    });
    console.log('Index composé status + location créé');

    // Lister tous les index pour vérification
    const indexes = await reportsCollection.listIndexes().toArray();
    console.log('\nIndex créés avec succès:');
    indexes.forEach(index => {
      console.log(`- ${index.name}: ${JSON.stringify(index.key)}`);
    });

    console.log('\n✅ Tous les index ont été créés avec succès!');
    
  } catch (error) {
    console.error('❌ Erreur lors de la création des index:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Connexion fermée');
  }
};

createIndexes();