const express = require('express');
const router = express.Router();
const {
  createReport,
  createReportWithFiles,
  getReports,
  getReportById,
  updateReport,
  updateReportStatus,
  assignReport,
  getUserReports,
  getNearbyActiveReports,
  confirmExistingReport,
  deleteReport
} = require('../controllers/reportController');
const { upload, handleUploadErrors } = require('../middleware/upload');
const { authMiddleware, adminMiddleware, agentMiddleware } = require('../middleware/auth');

// Routes publiques pour signalements anonymes
router.post('/', createReport);

// Route pour signalement avec upload de fichiers (peut être utilisée avec ou sans auth)
router.post('/with-files',
  upload.array('files', 10),
  handleUploadErrors,
  (req, res, next) => {
    // Vérifier si un token est présent
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (token) {
      // Si token présent, appliquer le middleware d'auth
      authMiddleware(req, res, next);
    } else {
      // Sinon, continuer sans authentification (signalement anonyme)
      next();
    }
  },
  createReportWithFiles
);

// Routes protégées
router.get('/', authMiddleware, getReports);
router.get('/my-reports', authMiddleware, getUserReports);
router.get('/nearby-active', authMiddleware, getNearbyActiveReports);

// Routes pour agents et admins
router.put('/:id/status', authMiddleware, agentMiddleware, updateReportStatus);

// Routes pour admins seulement
router.put('/:id/assign', authMiddleware, adminMiddleware, assignReport);

// Routes spécifiques avec paramètre :id (doivent être à la fin)
router.get('/:id', authMiddleware, getReportById);
router.put('/:id', authMiddleware, updateReport);
router.post('/:id/confirm', authMiddleware, confirmExistingReport);
router.delete('/:id', authMiddleware, deleteReport);

module.exports = router;