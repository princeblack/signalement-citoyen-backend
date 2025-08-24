const mongoose = require('mongoose');

const problemReportSchema = new mongoose.Schema({
  // Informations de base
  category: {
    type: String,
    required: true,
    enum: ['bug', 'crash', 'performance', 'ui', 'feature', 'data', 'security', 'other']
  },
  title: {
    type: String,
    required: true,
    maxlength: 100,
    trim: true
  },
  description: {
    type: String,
    required: true,
    maxlength: 500,
    trim: true
  },
  
  // Détails techniques (optionnels)
  steps: {
    type: String,
    maxlength: 300,
    trim: true
  },
  expectedResult: {
    type: String,
    maxlength: 200,
    trim: true
  },
  actualResult: {
    type: String,
    maxlength: 200,
    trim: true
  },
  
  // Priorité
  priority: {
    type: String,
    required: true,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  
  // Informations utilisateur (optionnelles selon préférences confidentialité)
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: function() {
      return this.includeUserInfo;
    }
  },
  userName: {
    type: String,
    // Stocké même si anonyme pour le suivi interne
  },
  userEmail: {
    type: String,
    // Stocké seulement si l'utilisateur accepte
  },
  userRole: {
    type: String,
  },
  accountCreated: {
    type: Date,
  },
  
  // Paramètres de confidentialité
  includeUserInfo: {
    type: Boolean,
    default: true
  },
  includeDeviceInfo: {
    type: Boolean,
    default: true
  },
  isAnonymous: {
    type: Boolean,
    default: false
  },
  
  // Informations de l'appareil (optionnelles selon préférences)
  deviceInfo: {
    platform: String,
    os: String,
    osVersion: String,
    appVersion: String,
    deviceModel: String,
    screenResolution: String,
    userAgent: String
  },
  
  // Informations de session
  sessionInfo: {
    timestamp: {
      type: Date,
      default: Date.now
    },
    userIpAddress: String, // Hashé pour confidentialité
    userAgent: String,
    appLanguage: String,
    timezone: String
  },
  
  // Statut du rapport
  status: {
    type: String,
    enum: ['new', 'acknowledged', 'in_progress', 'resolved', 'closed', 'duplicate'],
    default: 'new'
  },
  
  // Métadonnées pour le support technique
  internalNotes: [{
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    note: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  
  // Résolution
  resolution: {
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    resolutionNote: String,
    resolvedAt: Date,
    followUpRequired: {
      type: Boolean,
      default: false
    }
  },
  
  // Données techniques pour debugging
  errorLogs: [{
    logLevel: {
      type: String,
      enum: ['error', 'warning', 'info', 'debug']
    },
    message: String,
    stackTrace: String,
    timestamp: {
      type: Date,
      default: Date.now
    }
  }],
  
  // Classification automatique
  tags: [String], // Pour classification et recherche
  similarReports: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProblemReport'
  }],
  
  // Metrics
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  
  // Contact de retour (si utilisateur souhaite être contacté)
  contactInfo: {
    preferredMethod: {
      type: String,
      enum: ['email', 'phone', 'none'],
      default: 'none'
    },
    contactValue: String, // email ou téléphone selon la méthode
    contactPermission: {
      type: Boolean,
      default: false
    }
  }
}, {
  timestamps: true, // Ajoute createdAt et updatedAt automatiquement
  collection: 'problemreports'
});

// Index pour optimiser les recherches
problemReportSchema.index({ status: 1, createdAt: -1 });
problemReportSchema.index({ category: 1, priority: 1 });
problemReportSchema.index({ user: 1, createdAt: -1 });
problemReportSchema.index({ 'sessionInfo.timestamp': -1 });

// Méthodes du schéma
problemReportSchema.methods.anonymize = function() {
  // Anonymise les données sensibles tout en gardant les données techniques
  this.user = null;
  this.userEmail = null;
  this.userName = 'Utilisateur anonyme';
  this.sessionInfo.userIpAddress = null;
  this.contactInfo = {
    preferredMethod: 'none',
    contactValue: null,
    contactPermission: false
  };
  this.isAnonymous = true;
  return this.save();
};

problemReportSchema.methods.canBeContactedBack = function() {
  return this.contactInfo.contactPermission && 
         this.contactInfo.preferredMethod !== 'none' && 
         this.contactInfo.contactValue;
};

// Méthodes statiques
problemReportSchema.statics.getStatsByCategory = function() {
  return this.aggregate([
    {
      $group: {
        _id: '$category',
        count: { $sum: 1 },
        avgPriority: { $avg: { $cond: [
          { $eq: ['$priority', 'low'] }, 1,
          { $cond: [
            { $eq: ['$priority', 'medium'] }, 2,
            { $cond: [
              { $eq: ['$priority', 'high'] }, 3,
              4 // critical
            ]}
          ]}
        ]} }
      }
    },
    { $sort: { count: -1 } }
  ]);
};

problemReportSchema.statics.getOpenReports = function() {
  return this.find({
    status: { $in: ['new', 'acknowledged', 'in_progress'] }
  }).sort({ createdAt: -1 });
};

// Middleware pre-save pour validation et traitement
problemReportSchema.pre('save', function(next) {
  // Hasher l'adresse IP pour la confidentialité
  if (this.sessionInfo && this.sessionInfo.userIpAddress && !this.sessionInfo.userIpAddress.startsWith('hash_')) {
    const crypto = require('crypto');
    this.sessionInfo.userIpAddress = 'hash_' + crypto.createHash('sha256')
      .update(this.sessionInfo.userIpAddress)
      .digest('hex')
      .substring(0, 16);
  }
  
  // Auto-génération de tags basés sur le contenu
  if (this.isNew) {
    this.tags = this.generateTags();
  }
  
  next();
});

// Méthode pour générer des tags automatiquement
problemReportSchema.methods.generateTags = function() {
  const tags = [];
  
  // Tags basés sur la catégorie
  tags.push(this.category);
  
  // Tags basés sur la priorité
  tags.push(`priority_${this.priority}`);
  
  // Tags basés sur le contenu
  const content = `${this.title} ${this.description}`.toLowerCase();
  
  if (content.includes('crash') || content.includes('ferme') || content.includes('plante')) {
    tags.push('crash');
  }
  if (content.includes('lent') || content.includes('slow') || content.includes('performance')) {
    tags.push('performance');
  }
  if (content.includes('photo') || content.includes('image') || content.includes('camera')) {
    tags.push('media');
  }
  if (content.includes('login') || content.includes('connexion') || content.includes('auth')) {
    tags.push('authentication');
  }
  if (content.includes('notification') || content.includes('push')) {
    tags.push('notifications');
  }
  
  return [...new Set(tags)]; // Supprimer les doublons
};

// Ajouter un plugin de pagination simple
problemReportSchema.statics.paginate = async function(filter = {}, options = {}) {
  const page = parseInt(options.page) || 1;
  const limit = parseInt(options.limit) || 10;
  const skip = (page - 1) * limit;
  
  const query = this.find(filter);
  
  if (options.sort) {
    query.sort(options.sort);
  }
  
  if (options.populate) {
    query.populate(options.populate);
  }
  
  const [docs, totalDocs] = await Promise.all([
    query.skip(skip).limit(limit),
    this.countDocuments(filter)
  ]);
  
  const totalPages = Math.ceil(totalDocs / limit);
  
  return {
    docs,
    totalDocs,
    limit,
    page,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
    nextPage: page < totalPages ? page + 1 : null,
    prevPage: page > 1 ? page - 1 : null,
    pagingCounter: skip + 1
  };
};

// Export du modèle
module.exports = mongoose.model('ProblemReport', problemReportSchema);