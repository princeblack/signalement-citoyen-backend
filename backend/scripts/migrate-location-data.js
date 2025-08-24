const mongoose = require('mongoose');
require('dotenv').config();

const migrateLocationData = async () => {
  try {
    // Connexion à MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connecté');

    const db = mongoose.connection.db;
    const reportsCollection = db.collection('reports');

    // Trouver tous les documents qui n'ont pas de coordinates
    const documentsToUpdate = await reportsCollection.find({
      'location.coordinates': { $exists: false }
    }).toArray();

    console.log(`Trouvé ${documentsToUpdate.length} documents à migrer`);

    if (documentsToUpdate.length === 0) {
      console.log('Aucune migration nécessaire');
      return;
    }

    // Migrer chaque document
    for (const doc of documentsToUpdate) {
      if (doc.location && doc.location.latitude && doc.location.longitude) {
        const result = await reportsCollection.updateOne(
          { _id: doc._id },
          {
            $set: {
              'location.type': 'Point',
              'location.coordinates': [doc.location.longitude, doc.location.latitude]
            }
          }
        );
        console.log(`Document ${doc._id} migré:`, result.modifiedCount > 0 ? '✅' : '❌');
      } else {
        console.log(`⚠️  Document ${doc._id} n'a pas de coordonnées valides`);
      }
    }

    console.log('\n✅ Migration des données terminée!');
    
  } catch (error) {
    console.error('❌ Erreur lors de la migration:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Connexion fermée');
  }
};

migrateLocationData();