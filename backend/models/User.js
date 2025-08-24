const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: false,
    unique: true,
    sparse: true,
    lowercase: true
  },
  phone: {
    type: String,
    required: false,
    unique: true,
    sparse: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  name: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['citizen', 'admin', 'agent'],
    default: 'citizen'
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  profileImage: {
    type: String,
    required: false
  },
  location: {
    latitude: Number,
    longitude: Number,
    address: String
  },
  preferences: {
    language: {
      type: String,
      enum: ['fr', 'en'],
      default: 'fr'
    },
    notifications: {
      type: Boolean,
      default: true
    },
    anonymousReporting: {
      type: Boolean,
      default: false
    },
    shareLocation: {
      type: Boolean,
      default: true
    },
    publicProfile: {
      type: Boolean,
      default: false
    },
    showInLeaderboard: {
      type: Boolean,
      default: true
    },
    receiveNotifications: {
      type: Boolean,
      default: true
    },
    receiveEmails: {
      type: Boolean,
      default: false
    },
    dataSharingResearch: {
      type: Boolean,
      default: false
    },
    allowAnalytics: {
      type: Boolean,
      default: true
    },
    darkMode: {
      type: Boolean,
      default: false
    }
  },
  
  // Authentification à 2 facteurs
  twoFactorAuth: {
    enabled: {
      type: Boolean,
      default: false
    },
    secret: {
      type: String,
      required: false
    },
    backupCodes: [{
      code: {
        type: String,
        required: true
      },
      used: {
        type: Boolean,
        default: false
      },
      usedAt: {
        type: Date,
        required: false
      }
    }],
    enabledAt: {
      type: Date,
      required: false
    }
  },
  
  // Tokens FCM pour notifications push
  fcmTokens: [{
    token: { type: String, required: true },
    deviceId: String,
    platform: { type: String, enum: ['ios', 'android', 'web'] },
    createdAt: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true }
  }],
  // Système de points et badges
  points: {
    type: Number,
    default: 0,
    min: 0
  },
  badge: {
    type: String,
    enum: [
      'Semence du Faso',
      'Citoyen Observateur', 
      'Étalon Apprenti',
      'Nyenenga Débutant',
      'Citoyen Actif',
      'Baobab du Civisme',
      'Sentinelle Civique',
      'Protecteur du Faso',
      'Protecteur Urbain',
      'Petit Étalon',
      'Grand Étalon',
      'Héros du Civisme',
      'Héros du Faso',
      'Héritier de Yennenga'
    ]
  },
  pointsHistory: [{
    action: {
      type: String,
      required: true,
      enum: ['signalement_accepte', 'preuves_ajoutees', 'suivi_signalement', 'signalement_rejete']
    },
    points: {
      type: Number,
      required: true
    },
    description: {
      type: String,
      required: true
    },
    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Report',
      required: false
    },
    date: {
      type: Date,
      default: Date.now
    }
  }]
}, {
  timestamps: true
});

// Validation pré-sauvegarde : au moins email ou téléphone requis
userSchema.pre('save', function(next) {
  if (!this.email && !this.phone) {
    const error = new Error('Au moins un email ou un numéro de téléphone est requis');
    return next(error);
  }
  next();
});

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Mise à jour automatique du badge avant sauvegarde
userSchema.pre('save', function(next) {
  // Pour les nouveaux utilisateurs, s'assurer que le badge correspond aux points
  if (this.isNew) {
    this.updateBadge();
  }
  // Pour les utilisateurs existants, mettre à jour le badge si les points ont changé
  else if (this.isModified('points')) {
    this.updateBadge();
  }
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Méthode pour calculer et mettre à jour le badge
userSchema.methods.updateBadge = function() {
  const points = this.points;
  
  if (points >= 651) {
    this.badge = 'Héritier de Yennenga';
  } else if (points >= 601) {
    this.badge = 'Héros du Faso';
  } else if (points >= 551) {
    this.badge = 'Héros du Civisme';
  } else if (points >= 501) {
    this.badge = 'Grand Étalon';
  } else if (points >= 451) {
    this.badge = 'Petit Étalon';
  } else if (points >= 401) {
    this.badge = 'Protecteur Urbain';
  } else if (points >= 351) {
    this.badge = 'Protecteur du Faso';
  } else if (points >= 301) {
    this.badge = 'Sentinelle Civique';
  } else if (points >= 251) {
    this.badge = 'Baobab du Civisme';
  } else if (points >= 201) {
    this.badge = 'Citoyen Actif';
  } else if (points >= 151) {
    this.badge = 'Nyenenga Débutant';
  } else if (points >= 101) {
    this.badge = 'Étalon Apprenti';
  } else if (points >= 51) {
    this.badge = 'Citoyen Observateur';
  } else {
    this.badge = 'Semence du Faso';
  }
};

// Méthode pour ajouter des points avec historique
userSchema.methods.addPoints = function(action, points, description, reportId = null) {
  this.points = Math.max(0, this.points + points);
  
  this.pointsHistory.push({
    action,
    points,
    description,
    reportId,
    date: new Date()
  });
  
  this.updateBadge();
};

// Méthodes pour la gestion des tokens FCM
userSchema.methods.addFCMToken = function(token, deviceId, platform) {
  // Vérifier si le token existe déjà
  const existingToken = this.fcmTokens.find(t => t.token === token);
  if (existingToken) {
    existingToken.isActive = true;
    existingToken.createdAt = new Date();
    return;
  }

  // Désactiver les anciens tokens pour le même appareil
  if (deviceId) {
    this.fcmTokens.forEach(t => {
      if (t.deviceId === deviceId) {
        t.isActive = false;
      }
    });
  }

  // Ajouter le nouveau token
  this.fcmTokens.push({
    token,
    deviceId,
    platform,
    createdAt: new Date(),
    isActive: true
  });
};

userSchema.methods.removeFCMToken = function(token) {
  const tokenIndex = this.fcmTokens.findIndex(t => t.token === token);
  if (tokenIndex > -1) {
    this.fcmTokens[tokenIndex].isActive = false;
  }
};

userSchema.methods.getActiveFCMTokens = function() {
  return this.fcmTokens
    .filter(t => t.isActive)
    .map(t => t.token);
};

module.exports = mongoose.model('User', userSchema);