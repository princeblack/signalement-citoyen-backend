const mongoose = require('mongoose');

const appRatingSchema = new mongoose.Schema({
  // Informations de base
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  feedback: {
    type: String,
    maxlength: 500,
    trim: true
  },
  
  // Suggestions d'amélioration (pour les notes < 4)
  improvementSuggestions: [{
    type: String,
    enum: ['performance', 'interface', 'features', 'stability', 'notifications', 'navigation', 'design', 'content']
  }],
  
  // Informations utilisateur (optionnelles)
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  userName: {
    type: String,
    // Stocké même si anonyme pour éviter les doublons
  },
  userRole: {
    type: String,
    enum: ['citizen', 'agent', 'admin']
  },
  
  // Métadonnées
  isAnonymous: {
    type: Boolean,
    default: false
  },
  
  // Informations de session
  sessionInfo: {
    platform: {
      type: String,
      enum: ['ios', 'android', 'web']
    },
    appVersion: String,
    deviceModel: String,
    osVersion: String,
    timestamp: {
      type: Date,
      default: Date.now
    },
    userAgent: String,
    timezone: String
  },
  
  // Statut de l'évaluation
  status: {
    type: String,
    enum: ['pending', 'reviewed', 'responded'],
    default: 'pending'
  },
  
  // Réponse de l'équipe (optionnelle)
  response: {
    message: String,
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    respondedAt: Date
  },
  
  // Flags pour modération
  flags: {
    isSpam: {
      type: Boolean,
      default: false
    },
    isInappropriate: {
      type: Boolean,
      default: false
    },
    flaggedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    flaggedAt: Date,
    flagReason: String
  },
  
  // Analyse de sentiment (automatique)
  sentiment: {
    score: Number, // -1 (négatif) à 1 (positif)
    confidence: Number, // 0 à 1
    keywords: [String]
  },
  
  // Source de l'évaluation
  source: {
    type: String,
    enum: ['in_app', 'store', 'web', 'survey'],
    default: 'in_app'
  },
  
  // Suivi des actions
  actions: [{
    type: {
      type: String,
      enum: ['store_redirect', 'share', 'follow_up']
    },
    performedAt: {
      type: Date,
      default: Date.now
    },
    details: String
  }]
}, {
  timestamps: true,
  collection: 'appratings'
});

// Index pour optimiser les recherches
appRatingSchema.index({ rating: 1, createdAt: -1 });
appRatingSchema.index({ user: 1, createdAt: -1 });
appRatingSchema.index({ 'sessionInfo.platform': 1 });
appRatingSchema.index({ status: 1 });

// Éviter les doublons pour un même utilisateur
appRatingSchema.index({ user: 1 }, { 
  unique: true, 
  partialFilterExpression: { user: { $exists: true } }
});

// Méthodes du schéma
appRatingSchema.methods.addAction = function(actionType, details = '') {
  this.actions.push({
    type: actionType,
    details: details,
    performedAt: new Date()
  });
  return this.save();
};

appRatingSchema.methods.flagAsInappropriate = function(flaggedBy, reason) {
  this.flags = {
    isInappropriate: true,
    flaggedBy: flaggedBy,
    flaggedAt: new Date(),
    flagReason: reason
  };
  return this.save();
};

appRatingSchema.methods.respondToRating = function(message, respondedBy) {
  this.response = {
    message: message,
    respondedBy: respondedBy,
    respondedAt: new Date()
  };
  this.status = 'responded';
  return this.save();
};

// Méthodes statiques
appRatingSchema.statics.getAverageRating = function() {
  return this.aggregate([
    { $match: { 'flags.isSpam': { $ne: true }, 'flags.isInappropriate': { $ne: true } } },
    {
      $group: {
        _id: null,
        averageRating: { $avg: '$rating' },
        totalRatings: { $sum: 1 },
        ratingsDistribution: {
          $push: '$rating'
        }
      }
    },
    {
      $project: {
        _id: 0,
        averageRating: { $round: ['$averageRating', 2] },
        totalRatings: 1,
        fiveStars: {
          $size: {
            $filter: {
              input: '$ratingsDistribution',
              cond: { $eq: ['$$this', 5] }
            }
          }
        },
        fourStars: {
          $size: {
            $filter: {
              input: '$ratingsDistribution',
              cond: { $eq: ['$$this', 4] }
            }
          }
        },
        threeStars: {
          $size: {
            $filter: {
              input: '$ratingsDistribution',
              cond: { $eq: ['$$this', 3] }
            }
          }
        },
        twoStars: {
          $size: {
            $filter: {
              input: '$ratingsDistribution',
              cond: { $eq: ['$$this', 2] }
            }
          }
        },
        oneStar: {
          $size: {
            $filter: {
              input: '$ratingsDistribution',
              cond: { $eq: ['$$this', 1] }
            }
          }
        }
      }
    }
  ]);
};

appRatingSchema.statics.getRatingsByPlatform = function() {
  return this.aggregate([
    { $match: { 'flags.isSpam': { $ne: true } } },
    {
      $group: {
        _id: '$sessionInfo.platform',
        averageRating: { $avg: '$rating' },
        count: { $sum: 1 }
      }
    },
    { $sort: { count: -1 } }
  ]);
};

appRatingSchema.statics.getRecentFeedback = function(limit = 10) {
  return this.find({
    feedback: { $exists: true, $ne: '' },
    'flags.isInappropriate': { $ne: true },
    'flags.isSpam': { $ne: true }
  })
  .sort({ createdAt: -1 })
  .limit(limit)
  .populate('user', 'name role')
  .select('rating feedback createdAt user sessionInfo.platform');
};

appRatingSchema.statics.getImprovementSuggestions = function() {
  return this.aggregate([
    { $match: { improvementSuggestions: { $exists: true, $ne: [] } } },
    { $unwind: '$improvementSuggestions' },
    {
      $group: {
        _id: '$improvementSuggestions',
        count: { $sum: 1 },
        averageRating: { $avg: '$rating' }
      }
    },
    { $sort: { count: -1 } }
  ]);
};

// Middleware pre-save pour analyse automatique
appRatingSchema.pre('save', function(next) {
  // Analyse de sentiment basique si feedback présent
  if (this.feedback && this.isNew) {
    this.sentiment = this.analyzeSentiment(this.feedback);
  }
  
  next();
});

// Méthode d'analyse de sentiment simple
appRatingSchema.methods.analyzeSentiment = function(text) {
  const positiveWords = ['excellent', 'génial', 'super', 'parfait', 'formidable', 'satisfait', 'content', 'utile', 'pratique', 'efficace'];
  const negativeWords = ['mauvais', 'nul', 'horrible', 'décevant', 'frustrant', 'inutile', 'lent', 'bug', 'problème', 'erreur'];
  
  const words = text.toLowerCase().split(/\s+/);
  let score = 0;
  const foundKeywords = [];
  
  words.forEach(word => {
    if (positiveWords.includes(word)) {
      score += 1;
      foundKeywords.push(word);
    } else if (negativeWords.includes(word)) {
      score -= 1;
      foundKeywords.push(word);
    }
  });
  
  // Normaliser le score entre -1 et 1
  const normalizedScore = Math.max(-1, Math.min(1, score / Math.max(words.length / 10, 1)));
  
  return {
    score: normalizedScore,
    confidence: Math.min(foundKeywords.length / 5, 1), // Confiance basée sur le nombre de mots-clés trouvés
    keywords: foundKeywords
  };
};

module.exports = mongoose.model('AppRating', appRatingSchema);