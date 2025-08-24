const express = require('express');
const router = express.Router();
const {
  createRestrictedArea,
  getRestrictedAreas,
  getRestrictedAreaById,
  updateRestrictedArea,
  deleteRestrictedArea,
  checkPointInRestrictedArea,
  getRestrictedAreaStats,
  toggleRestrictedArea
} = require('../controllers/restrictedAreaController');
const auth = require('../middleware/auth');

// Middleware pour vérifier les privilèges admin
const adminAuth = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Accès refusé. Privilèges administrateur requis.'
    });
  }
  next();
};

// Routes publiques/semi-publiques

// Vérifier si un point est dans une zone interdite (pour l'app mobile)
router.post('/check-point', auth.optional, checkPointInRestrictedArea);

// Récupérer les zones interdites actives dans une région (pour l'app mobile)
router.get('/active', auth.optional, (req, res, next) => {
  // Forcer isActive=true pour cette route
  req.query.isActive = 'true';
  getRestrictedAreas(req, res, next);
});

// Routes d'administration (nécessitent une authentification admin)

// Obtenir les statistiques des zones interdites
router.get('/stats', auth.required, adminAuth, getRestrictedAreaStats);

// CRUD des zones interdites
router.post('/', auth.required, adminAuth, createRestrictedArea);
router.get('/', auth.required, adminAuth, getRestrictedAreas);
router.get('/:id', auth.required, adminAuth, getRestrictedAreaById);
router.put('/:id', auth.required, adminAuth, updateRestrictedArea);
router.delete('/:id', auth.required, adminAuth, deleteRestrictedArea);

// Activer/Désactiver une zone
router.patch('/:id/toggle', auth.required, adminAuth, toggleRestrictedArea);

// Routes d'analyse et monitoring (admin seulement)

// Obtenir les zones par ville
router.get('/cities/:city', auth.required, adminAuth, (req, res, next) => {
  req.query.city = req.params.city;
  getRestrictedAreas(req, res, next);
});

// Obtenir les zones par priorité
router.get('/priority/:priority', auth.required, adminAuth, (req, res, next) => {
  req.query.priority = req.params.priority;
  getRestrictedAreas(req, res, next);
});

// Obtenir les zones par raison
router.get('/reason/:reason', auth.required, adminAuth, (req, res, next) => {
  req.query.reason = req.params.reason;
  getRestrictedAreas(req, res, next);
});

module.exports = router;