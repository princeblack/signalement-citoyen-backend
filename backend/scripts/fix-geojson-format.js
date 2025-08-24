const mongoose = require('mongoose');
require('dotenv').config();

const fixGeoJSONFormat = async () => {
  try {
    // Connexion à MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connecté');

    const db = mongoose.connection.db;
    const reportsCollection = db.collection('reports');

    // Trouver tous les documents
    const documents = await reportsCollection.find({}).toArray();
    console.log(`Trouvé ${documents.length} documents à corriger`);

    // Corriger chaque document
    for (const doc of documents) {
      if (doc.location && doc.location.latitude && doc.location.longitude) {
        // Restructurer la location en format GeoJSON pur
        const newLocation = {
          type: 'Point',
          coordinates: [doc.location.longitude, doc.location.latitude],
          address: doc.location.address,
          district: doc.location.district,
          city: doc.location.city
        };

        const result = await reportsCollection.updateOne(
          { _id: doc._id },
          {
            $set: { location: newLocation },
            $unset: { 
              'location.latitude': '',
              'location.longitude': ''
            }
          }
        );
        console.log(`Document ${doc._id} corrigé:`, result.modifiedCount > 0 ? '✅' : '❌');
      }
    }

    console.log('\n✅ Correction du format GeoJSON terminée!');
    
  } catch (error) {
    console.error('❌ Erreur lors de la correction:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Connexion fermée');
  }
};

fixGeoJSONFormat();