const mongoose = require('mongoose');

const verificationCodeSchema = new mongoose.Schema({
  phone: {
    type: String,
    required: true,
    index: true
  },
  code: {
    type: String,
    required: true
  },
  type: {
    type: String,
    required: true,
    enum: ['phone_verification', 'password_reset', 'login_verification'],
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false // Peut être null pour les nouveaux utilisateurs
  },
  isUsed: {
    type: Boolean,
    default: false
  },
  attempts: {
    type: Number,
    default: 0
  },
  maxAttempts: {
    type: Number,
    default: 3
  },
  expiresAt: {
    type: Date,
    required: true,
    index: { expireAfterSeconds: 0 } // MongoDB supprimera automatiquement les documents expirés
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  // Métadonnées pour le tracking
  ipAddress: String,
  userAgent: String,
  // Informations SMS
  smsProvider: {
    type: String,
    enum: ['twilio', 'orange', 'development']
  },
  smsMessageId: String,
  smsStatus: {
    type: String,
    enum: ['sent', 'delivered', 'failed', 'pending']
  }
}, {
  timestamps: true
});

// Index composé pour optimiser les requêtes
verificationCodeSchema.index({ phone: 1, type: 1, isUsed: 1 });
verificationCodeSchema.index({ code: 1, type: 1, isUsed: 1 });

// Méthode statique pour créer un nouveau code
verificationCodeSchema.statics.createCode = async function(data) {
  const { phone, type, userId = null, durationMinutes = 10 } = data;
  
  // Invalider les anciens codes du même type pour ce numéro
  await this.updateMany(
    { phone, type, isUsed: false },
    { isUsed: true }
  );
  
  // Générer un nouveau code
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + (durationMinutes * 60 * 1000));
  
  return await this.create({
    phone,
    code,
    type,
    userId,
    expiresAt
  });
};

// Méthode statique pour vérifier un code
verificationCodeSchema.statics.verifyCode = async function(phone, code, type) {
  const verificationCode = await this.findOne({
    phone,
    code,
    type,
    isUsed: false,
    expiresAt: { $gt: new Date() }
  });

  if (!verificationCode) {
    return {
      success: false,
      error: 'Code invalide ou expiré'
    };
  }

  // Incrémenter les tentatives
  verificationCode.attempts += 1;

  // Vérifier le nombre de tentatives
  if (verificationCode.attempts > verificationCode.maxAttempts) {
    verificationCode.isUsed = true;
    await verificationCode.save();
    
    return {
      success: false,
      error: 'Trop de tentatives. Demandez un nouveau code.'
    };
  }

  await verificationCode.save();

  return {
    success: true,
    verificationCode,
    remainingAttempts: verificationCode.maxAttempts - verificationCode.attempts
  };
};

// Méthode statique pour marquer un code comme utilisé
verificationCodeSchema.statics.markAsUsed = async function(codeId) {
  return await this.findByIdAndUpdate(
    codeId,
    { isUsed: true },
    { new: true }
  );
};

// Méthode statique pour nettoyer les anciens codes
verificationCodeSchema.statics.cleanupExpiredCodes = async function() {
  const result = await this.deleteMany({
    expiresAt: { $lt: new Date() }
  });
  
  console.log(`Nettoyage: ${result.deletedCount} codes expirés supprimés`);
  return result;
};

// Méthode statique pour obtenir les statistiques
verificationCodeSchema.statics.getStats = async function() {
  const stats = await this.aggregate([
    {
      $group: {
        _id: '$type',
        total: { $sum: 1 },
        used: { $sum: { $cond: ['$isUsed', 1, 0] } },
        expired: { $sum: { $cond: [{ $lt: ['$expiresAt', new Date()] }, 1, 0] } }
      }
    }
  ]);
  
  return stats;
};

// Middleware pour mettre à jour les métadonnées SMS
verificationCodeSchema.methods.updateSMSStatus = function(provider, messageId, status = 'sent') {
  this.smsProvider = provider;
  this.smsMessageId = messageId;
  this.smsStatus = status;
  return this.save();
};

module.exports = mongoose.model('VerificationCode', verificationCodeSchema);