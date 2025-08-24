const mongoose = require('mongoose');
require('dotenv').config();

const cleanAndCreateIndex = async () => {
  try {
    // Connexion à MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connecté');

    const db = mongoose.connection.db;
    const reportsCollection = db.collection('reports');

    // ATTENTION: Ceci va supprimer TOUS les signalements existants
    console.log('⚠️  ATTENTION: Cette opération va supprimer tous les signalements existants!');
    console.log('Les nouveaux signalements seront créés avec le bon format GeoJSON.');
    
    // Supprimer tous les documents
    const deleteResult = await reportsCollection.deleteMany({});
    console.log(`🗑️  ${deleteResult.deletedCount} documents supprimés`);

    // Créer l'index géospatial maintenant que la collection est vide
    const indexResult = await reportsCollection.createIndex({ 
      "location": "2dsphere" 
    });
    console.log('✅ Index géospatial créé:', indexResult);

    // Créer les autres index utiles
    await reportsCollection.createIndex({ "status": 1 });
    console.log('✅ Index sur status créé');

    await reportsCollection.createIndex({ "category": 1 });
    console.log('✅ Index sur category créé');

    await reportsCollection.createIndex({ "createdAt": -1 });
    console.log('✅ Index sur createdAt créé');

    await reportsCollection.createIndex({ 
      "status": 1, 
      "location": "2dsphere" 
    });
    console.log('✅ Index composé status + location créé');

    // Lister tous les index pour vérification
    const indexes = await reportsCollection.listIndexes().toArray();
    console.log('\n📋 Index créés:');
    indexes.forEach(index => {
      console.log(`   - ${index.name}: ${JSON.stringify(index.key)}`);
    });

    console.log('\n✅ Nettoyage et création d\'index terminés!');
    console.log('🔄 Vous pouvez maintenant créer de nouveaux signalements.');
    
  } catch (error) {
    console.error('❌ Erreur:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Connexion fermée');
  }
};

cleanAndCreateIndex();