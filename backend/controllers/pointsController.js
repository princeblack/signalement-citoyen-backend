const User = require('../models/User');

// Fonction utilitaire pour mettre à jour les points d'un utilisateur
const updateUserPoints = async (userId, action, points, description, reportId = null) => {
  try {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('Utilisateur introuvable');
    }

    user.addPoints(action, points, description, reportId);
    await user.save();

    return {
      success: true,
      user: {
        points: user.points,
        badge: user.badge,
        pointsHistory: user.pointsHistory
      }
    };
  } catch (error) {
    console.error('Erreur lors de la mise à jour des points:', error);
    throw error;
  }
};

// Contrôleur pour ajouter des points manuellement (admin uniquement)
const addPoints = async (req, res) => {
  try {
    const { userId, action, points, description, reportId } = req.body;

    // Vérifier que l'utilisateur actuel est admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Accès non autorisé. Admin requis.'
      });
    }

    const result = await updateUserPoints(userId, action, points, description, reportId);

    res.status(200).json({
      success: true,
      message: 'Points mis à jour avec succès',
      data: result.user
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de l\'ajout des points',
      error: error.message
    });
  }
};

// Récupérer les points et badge d'un utilisateur
const getUserPointsAndBadge = async (req, res) => {
  try {
    const userId = req.params.userId || req.user.id;
    
    const user = await User.findById(userId).select('points badge pointsHistory name');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur introuvable'
      });
    }

    res.status(200).json({
      success: true,
      data: {
        points: user.points,
        badge: user.badge,
        pointsHistory: user.pointsHistory.sort((a, b) => new Date(b.date) - new Date(a.date)),
        name: user.name
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des données',
      error: error.message
    });
  }
};

// Récupérer le classement des utilisateurs par points
const getLeaderboard = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const users = await User.find({ role: 'citizen' })
      .select('name points badge')
      .sort({ points: -1 })
      .limit(limit);

    res.status(200).json({
      success: true,
      data: users.map((user, index) => ({
        rank: index + 1,
        name: user.name,
        points: user.points,
        badge: user.badge
      }))
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération du classement',
      error: error.message
    });
  }
};

// Fonctions d'attribution de points automatiques selon les actions
const awardPointsForValidReport = async (userId, reportId) => {
  return updateUserPoints(
    userId, 
    'signalement_accepte', 
    10, 
    'Signalement valide accepté par l\'administration',
    reportId
  );
};

const deductPointsForRejectedReport = async (userId, reportId) => {
  return updateUserPoints(
    userId, 
    'signalement_rejete', 
    -15, 
    'Signalement rejeté ou considéré comme abusif',
    reportId
  );
};

const awardPointsForAdditionalEvidence = async (userId, reportId) => {
  return updateUserPoints(
    userId, 
    'preuves_ajoutees', 
    5, 
    'Ajout de preuves supplémentaires utiles',
    reportId
  );
};

const awardPointsForReportUpdate = async (userId, reportId) => {
  return updateUserPoints(
    userId, 
    'suivi_signalement', 
    3, 
    'Mise à jour ou suivi d\'un signalement existant',
    reportId
  );
};

module.exports = {
  addPoints,
  getUserPointsAndBadge,
  getLeaderboard,
  updateUserPoints,
  awardPointsForValidReport,
  deductPointsForRejectedReport,
  awardPointsForAdditionalEvidence,
  awardPointsForReportUpdate
};