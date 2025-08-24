const mongoose = require('mongoose');

const emailResetTokenSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    lowercase: true
  },
  token: {
    type: String,
    required: true,
    unique: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 3600 // Expire après 1 heure
  },
  used: {
    type: Boolean,
    default: false
  },
  usedAt: {
    type: Date
  }
});

// Index pour améliorer les performances
emailResetTokenSchema.index({ email: 1, createdAt: -1 });
emailResetTokenSchema.index({ userId: 1, createdAt: -1 });
// Note: token a déjà un index unique automatique via unique: true

// Méthode statique pour créer un nouveau token
emailResetTokenSchema.statics.createResetToken = async function(email, userId, token) {
  try {
    // Supprimer les anciens tokens non utilisés pour cet email
    await this.deleteMany({ 
      email: email, 
      used: false 
    });

    // Créer le nouveau token
    const resetToken = new this({
      email,
      userId,
      token
    });

    await resetToken.save();
    return resetToken;
  } catch (error) {
    console.error('Erreur création token reset:', error);
    throw new Error('Impossible de créer le token de réinitialisation');
  }
};

// Méthode statique pour vérifier et utiliser un token
emailResetTokenSchema.statics.verifyToken = async function(email, token) {
  try {
    const resetToken = await this.findOne({
      email: email.toLowerCase(),
      token: token,
      used: false
    });

    if (!resetToken) {
      return { 
        valid: false, 
        error: 'Token invalide ou expiré' 
      };
    }

    // Marquer le token comme utilisé
    resetToken.used = true;
    resetToken.usedAt = new Date();
    await resetToken.save();

    return { 
      valid: true, 
      userId: resetToken.userId,
      email: resetToken.email
    };
  } catch (error) {
    console.error('Erreur vérification token reset:', error);
    return { 
      valid: false, 
      error: 'Erreur lors de la vérification du token' 
    };
  }
};

// Méthode statique pour obtenir des statistiques
emailResetTokenSchema.statics.getStats = async function() {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const stats = await Promise.all([
      this.countDocuments({ createdAt: { $gte: today } }),
      this.countDocuments({ used: true, usedAt: { $gte: today } }),
      this.countDocuments({ used: false })
    ]);

    return {
      tokensCreatedToday: stats[0],
      tokensUsedToday: stats[1],
      pendingTokens: stats[2]
    };
  } catch (error) {
    console.error('Erreur stats tokens reset:', error);
    return {
      tokensCreatedToday: 0,
      tokensUsedToday: 0,
      pendingTokens: 0
    };
  }
};

// Middleware pour nettoyer automatiquement les anciens tokens
emailResetTokenSchema.pre('save', function() {
  // Les tokens expirent automatiquement grâce à l'index TTL
  // Pas besoin de logique supplémentaire
});

module.exports = mongoose.model('EmailResetToken', emailResetTokenSchema);