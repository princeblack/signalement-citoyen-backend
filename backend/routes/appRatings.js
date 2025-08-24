const express = require('express');
const router = express.Router();
const {
  createAppRating,
  getRatingStats,
  getAllRatings,
  respondToRating,
  flagRating,
  recordAction,
  deleteRating
} = require('../controllers/appRatingController');
const auth = require('../middleware/auth');

// Routes publiques
// Créer une évaluation - accessible aux utilisateurs connectés ou anonymes
router.post('/', auth.optional, createAppRating);

// Obtenir les statistiques publiques des évaluations
router.get('/stats', getRatingStats);

// Routes protégées (nécessitent une authentification)
// Enregistrer une action utilisateur sur une évaluation
router.post('/:id/actions', auth.optional, recordAction);

// Routes administrateur (nécessitent des privilèges admin)
const adminAuth = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Accès refusé. Privilèges administrateur requis.'
    });
  }
  next();
};

// Récupérer toutes les évaluations avec pagination et filtres (admin seulement)
router.get('/admin', auth.required, adminAuth, getAllRatings);

// Répondre à une évaluation (admin seulement)
router.post('/admin/:id/respond', auth.required, adminAuth, respondToRating);

// Signaler une évaluation comme inappropriée ou spam (admin seulement)
router.patch('/admin/:id/flag', auth.required, adminAuth, flagRating);

// Supprimer une évaluation (admin seulement)
router.delete('/admin/:id', auth.required, adminAuth, deleteRating);

module.exports = router;