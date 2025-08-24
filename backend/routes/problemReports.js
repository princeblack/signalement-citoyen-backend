const express = require('express');
const router = express.Router();
const {
  createProblemReport,
  getProblemReports,
  getProblemReportById,
  updateProblemReportStatus,
  getProblemReportsStats,
  deleteProblemReport,
  anonymizeProblemReport
} = require('../controllers/problemReportController');
const auth = require('../middleware/auth');

// Routes publiques (peuvent être utilisées sans authentification)
// Créer un rapport de problème - accessible aux utilisateurs anonymes
router.post('/', auth.optional, createProblemReport);

// Routes protégées (nécessitent une authentification)
// Récupérer les rapports de l'utilisateur connecté
router.get('/my-reports', auth.required, async (req, res) => {
  try {
    const reports = await require('../models/ProblemReport')
      .find({ user: req.user.id })
      .sort({ createdAt: -1 })
      .select('category title description priority status createdAt updatedAt');

    res.json({
      success: true,
      data: reports
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération de vos rapports'
    });
  }
});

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

// Statistiques des rapports (admin seulement)
router.get('/stats', auth.required, adminAuth, getProblemReportsStats);

// Récupérer tous les rapports avec pagination et filtres (admin seulement)
router.get('/admin', auth.required, adminAuth, getProblemReports);

// Récupérer un rapport spécifique (admin seulement)
router.get('/admin/:id', auth.required, adminAuth, getProblemReportById);

// Mettre à jour le statut d'un rapport (admin seulement)
router.patch('/admin/:id/status', auth.required, adminAuth, updateProblemReportStatus);

// Anonymiser un rapport (admin seulement, pour conformité RGPD)
router.patch('/admin/:id/anonymize', auth.required, adminAuth, anonymizeProblemReport);

// Supprimer un rapport (admin seulement)
router.delete('/admin/:id', auth.required, adminAuth, deleteProblemReport);

module.exports = router;