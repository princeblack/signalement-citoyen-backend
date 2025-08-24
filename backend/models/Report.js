const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  category: {
    type: String,
    required: true,
    enum: [
      'incivisme', 
      'corruption', 
      'desordre', 
      'infractions', 
      'hygiene', 
      'circulation',
      'environnement',
      'securite',
      'autre'
    ]
  },
  urgency: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  status: {
    type: String,
    enum: ['pending', 'assigned', 'in_progress', 'resolved', 'rejected'],
    default: 'pending'
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
      index: '2dsphere'
    },
    address: {
      type: String,
      required: true
    },
    district: String,
    city: String
  },
  evidence: {
    photos: [{
      url: String,
      description: String
    }],
    videos: [{
      url: String,
      description: String
    }],
    audio: {
      url: String,
      transcription: String
    }
  },
  reporter: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: function() {
      return !this.isAnonymous;
    }
  },
  isAnonymous: {
    type: Boolean,
    default: false
  },
  assignedTo: {
    agent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    service: String,
    assignedAt: Date
  },
  updates: [{
    message: String,
    status: String,
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    evidence: {
      photos: [String],
      videos: [String]
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  resolution: {
    description: String,
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    resolvedAt: Date,
    evidence: {
      photos: [String],
      videos: [String]
    }
  },
  // Gestion des signalements multiples
  isDuplicate: {
    type: Boolean,
    default: false
  },
  originalReport: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Report',
    required: function() {
      return this.isDuplicate;
    }
  },
  witnessCount: {
    type: Number,
    default: 1, // Le rapporteur initial compte comme témoin
    min: 1
  },
  witnesses: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    confirmedAt: {
      type: Date,
      default: Date.now
    },
    additionalEvidence: {
      photos: [{
        url: String,
        description: String
      }],
      videos: [{
        url: String,
        description: String
      }],
      comment: String
    }
  }],
  // Configuration de détection de doublons
  duplicateDetectionRadius: {
    type: Number,
    default: 30 // mètres, sera ajusté selon zone urbaine/rurale
  }
}, {
  timestamps: true
});


// Méthodes pour la gestion des doublons
reportSchema.methods.addWitness = function(userId, additionalEvidence = {}) {
  // Vérifier si l'utilisateur n'est pas déjà témoin
  const existingWitness = this.witnesses.find(w => w.user.toString() === userId.toString());
  if (existingWitness) {
    throw new Error('Cet utilisateur a déjà confirmé ce signalement');
  }

  this.witnesses.push({
    user: userId,
    additionalEvidence
  });
  this.witnessCount = this.witnesses.length + 1; // +1 pour le rapporteur initial
};

reportSchema.methods.getMainReport = function() {
  return this.isDuplicate ? this.originalReport : this._id;
};

// Méthode statique pour calculer la distance entre deux points (formule de Haversine)
reportSchema.statics.calculateDistance = function(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Rayon de la Terre en mètres
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
          Math.cos(φ1) * Math.cos(φ2) *
          Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c; // Distance en mètres
};

// Méthode pour comparer les descriptions (simple matching par mots)
reportSchema.statics.compareDescriptions = function(desc1, desc2, threshold = 0.6) {
  const words1 = desc1.toLowerCase().split(/\s+/).filter(word => word.length > 3);
  const words2 = desc2.toLowerCase().split(/\s+/).filter(word => word.length > 3);
  
  if (words1.length === 0 || words2.length === 0) return false;
  
  const intersection = words1.filter(word => words2.includes(word));
  const similarity = intersection.length / Math.max(words1.length, words2.length);
  
  return similarity >= threshold;
};

// Méthode pour détecter les doublons potentiels
reportSchema.statics.findPotentialDuplicates = async function(newReport) {
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  
  // Déterminer le rayon selon la zone (urbaine/rurale)
  // Pour simplifier, on considère les grandes villes comme urbaines
  const isUrbanArea = newReport.location.city && 
    ['Ouagadougou', 'Bobo-Dioulasso', 'Koudougou', 'Banfora', 'Ouahigouya'].includes(newReport.location.city);
  const searchRadius = isUrbanArea ? 30 : 100; // mètres
  
  // Rechercher les signalements récents de même catégorie
  const candidateReports = await this.find({
    category: newReport.category,
    createdAt: { $gte: twentyFourHoursAgo },
    isDuplicate: false, // Seulement les rapports originaux
    status: { $ne: 'rejected' }
  });
  
  const duplicates = [];
  
  for (const report of candidateReports) {
    const distance = this.calculateDistance(
      newReport.location.coordinates[1], // latitude
      newReport.location.coordinates[0], // longitude
      report.location.coordinates[1],    // latitude
      report.location.coordinates[0]     // longitude
    );
    
    if (distance <= searchRadius) {
      const descriptionMatch = this.compareDescriptions(
        newReport.description,
        report.description
      );
      
      if (descriptionMatch) {
        duplicates.push({
          report,
          distance,
          similarity: descriptionMatch
        });
      }
    }
  }
  
  return duplicates;
};

// Indexes for efficient queries
// Index géospatial pour les requêtes $geoNear - OBLIGATOIRE
reportSchema.index({ 
  "location": "2dsphere" 
});
reportSchema.index({ category: 1, status: 1 });
reportSchema.index({ createdAt: -1 });
reportSchema.index({ 'assignedTo.agent': 1 });
reportSchema.index({ isDuplicate: 1, originalReport: 1 });
reportSchema.index({ category: 1, createdAt: -1, isDuplicate: 1 });

module.exports = mongoose.model('Report', reportSchema);