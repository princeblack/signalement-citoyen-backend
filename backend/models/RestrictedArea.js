const mongoose = require('mongoose');

const restrictedAreaSchema = new mongoose.Schema({
  // Informations générales
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  
  description: {
    type: String,
    trim: true,
    maxlength: 500
  },
  
  // Localisation
  city: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  
  country: {
    type: String,
    default: 'Burkina Faso',
    trim: true
  },
  
  // Zone géographique (GeoJSON Polygon)
  polygon: {
    type: {
      type: String,
      enum: ['Polygon'],
      required: true,
      default: 'Polygon'
    },
    coordinates: {
      type: [[[Number]]], // Array of LinearRings: [[[lng, lat], [lng, lat], ...]]
      required: true,
      validate: {
        validator: function(coords) {
          // Vérifier que c'est un polygone valide
          if (!coords || coords.length === 0) return false;
          
          // Vérifier chaque LinearRing
          for (const ring of coords) {
            if (!ring || ring.length < 4) return false; // Un polygone doit avoir au moins 4 points
            
            // Vérifier que le premier et dernier point sont identiques (polygone fermé)
            const first = ring[0];
            const last = ring[ring.length - 1];
            if (first[0] !== last[0] || first[1] !== last[1]) return false;
            
            // Vérifier que chaque point a exactement 2 coordonnées [lng, lat]
            for (const point of ring) {
              if (!point || point.length !== 2) return false;
              if (typeof point[0] !== 'number' || typeof point[1] !== 'number') return false;
              
              // Vérifier les limites géographiques raisonnables pour le Burkina Faso
              const [lng, lat] = point;
              if (lng < -6 || lng > 3 || lat < 9 || lat > 16) return false;
            }
          }
          
          return true;
        },
        message: 'Format de polygone GeoJSON invalide'
      }
    }
  },
  
  // Métadonnées
  isActive: {
    type: Boolean,
    default: true
  },
  
  reason: {
    type: String,
    enum: ['security', 'safety', 'private', 'government', 'military', 'other'],
    default: 'security'
  },
  
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  
  // Statistiques
  area: {
    type: Number, // Aire en km²
    default: 0
  },
  
  blockedReports: {
    type: Number,
    default: 0
  },
  
  // Audit trail
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  createdAt: {
    type: Date,
    default: Date.now
  },
  
  updatedAt: {
    type: Date,
    default: Date.now
  },
  
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true,
  collection: 'restrictedareas'
});

// Index géospatial pour les requêtes de localisation
restrictedAreaSchema.index({ polygon: '2dsphere' });

// Index composé pour les requêtes fréquentes
restrictedAreaSchema.index({ city: 1, isActive: 1 });
restrictedAreaSchema.index({ createdAt: -1 });
restrictedAreaSchema.index({ priority: 1, isActive: 1 });

// Middleware pre-save pour calculer l'aire et mettre à jour updatedAt
restrictedAreaSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  
  // Calculer l'aire approximative du polygone
  if (this.isModified('polygon')) {
    try {
      this.area = this.calculatePolygonArea();
    } catch (error) {
      console.log('Erreur calcul aire:', error.message);
      this.area = 0;
    }
  }
  
  next();
});

// Méthode pour calculer l'aire du polygone (approximation)
restrictedAreaSchema.methods.calculatePolygonArea = function() {
  if (!this.polygon || !this.polygon.coordinates || this.polygon.coordinates.length === 0) {
    return 0;
  }
  
  const coords = this.polygon.coordinates[0]; // Premier LinearRing
  if (coords.length < 4) return 0;
  
  // Formule de Shoelace pour calculer l'aire (approximation)
  let area = 0;
  const n = coords.length - 1; // Exclure le dernier point (identique au premier)
  
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += coords[i][0] * coords[j][1];
    area -= coords[j][0] * coords[i][1];
  }
  
  area = Math.abs(area) / 2;
  
  // Conversion approximative en km² (très approximative car ne tient pas compte de la courbure terrestre)
  const kmPerDegree = 111; // km par degré de latitude/longitude (approximation)
  return area * kmPerDegree * kmPerDegree;
};

// Méthode statique pour vérifier si un point est dans une zone interdite
restrictedAreaSchema.statics.isPointInRestrictedArea = async function(longitude, latitude) {
  try {
    const point = {
      type: 'Point',
      coordinates: [longitude, latitude]
    };
    
    const restrictedArea = await this.findOne({
      isActive: true,
      polygon: {
        $geoIntersects: {
          $geometry: point
        }
      }
    }).populate('createdBy', 'name email');
    
    return restrictedArea;
  } catch (error) {
    console.error('Erreur vérification zone interdite:', error);
    return null;
  }
};

// Méthode statique pour obtenir toutes les zones actives dans une région
restrictedAreaSchema.statics.getActiveAreasInBounds = async function(bounds) {
  try {
    // bounds: { north, south, east, west }
    const boundingBox = {
      type: 'Polygon',
      coordinates: [[
        [bounds.west, bounds.south],
        [bounds.east, bounds.south], 
        [bounds.east, bounds.north],
        [bounds.west, bounds.north],
        [bounds.west, bounds.south]
      ]]
    };
    
    return await this.find({
      isActive: true,
      polygon: {
        $geoIntersects: {
          $geometry: boundingBox
        }
      }
    }).populate('createdBy', 'name').sort({ priority: -1, createdAt: -1 });
  } catch (error) {
    console.error('Erreur récupération zones dans bounds:', error);
    return [];
  }
};

// Méthode pour incrémenter le compteur de signalements bloqués
restrictedAreaSchema.methods.incrementBlockedReports = async function() {
  this.blockedReports += 1;
  await this.save();
};

// Méthode pour obtenir le centre du polygone (centroid approximatif)
restrictedAreaSchema.methods.getCenter = function() {
  if (!this.polygon || !this.polygon.coordinates || this.polygon.coordinates.length === 0) {
    return null;
  }
  
  const coords = this.polygon.coordinates[0];
  let centerLng = 0;
  let centerLat = 0;
  const pointsCount = coords.length - 1; // Exclure le dernier point dupliqué
  
  for (let i = 0; i < pointsCount; i++) {
    centerLng += coords[i][0];
    centerLat += coords[i][1];
  }
  
  return {
    longitude: centerLng / pointsCount,
    latitude: centerLat / pointsCount
  };
};

// Méthode statique pour les statistiques
restrictedAreaSchema.statics.getStats = async function() {
  const stats = await this.aggregate([
    {
      $group: {
        _id: null,
        totalAreas: { $sum: 1 },
        activeAreas: {
          $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] }
        },
        totalBlockedReports: { $sum: '$blockedReports' },
        totalArea: { $sum: '$area' },
        byReason: {
          $push: {
            reason: '$reason',
            count: 1
          }
        },
        byPriority: {
          $push: {
            priority: '$priority', 
            count: 1
          }
        }
      }
    }
  ]);
  
  return stats[0] || {
    totalAreas: 0,
    activeAreas: 0,
    totalBlockedReports: 0,
    totalArea: 0,
    byReason: [],
    byPriority: []
  };
};

// Export du modèle
module.exports = mongoose.model('RestrictedArea', restrictedAreaSchema);