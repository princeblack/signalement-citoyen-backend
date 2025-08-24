const Report = require('../models/Report');
const { cleanupFiles } = require('../middleware/upload');

const createReportWithFiles = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      urgency = 'medium',
      location,
      isAnonymous = false
    } = req.body;

    // Validation des données requises
    if (!title || !description || !category || !location) {
      // Nettoyer les fichiers uploadés en cas d'erreur
      if (req.files) cleanupFiles(req.files);
      return res.status(400).json({ 
        message: 'Titre, description, catégorie et localisation sont requis' 
      });
    }

    // Parser la localisation si elle est en string
    let parsedLocation;
    if (typeof location === 'string') {
      try {
        parsedLocation = JSON.parse(location);
      } catch (error) {
        // Nettoyer les fichiers uploadés en cas d'erreur
        if (req.files) cleanupFiles(req.files);
        return res.status(400).json({ 
          message: 'Format de localisation invalide' 
        });
      }
    } else {
      parsedLocation = location;
    }

    if (!parsedLocation.latitude || !parsedLocation.longitude || !parsedLocation.address) {
      // Nettoyer les fichiers uploadés en cas d'erreur
      if (req.files) cleanupFiles(req.files);
      return res.status(400).json({ 
        message: 'Latitude, longitude et adresse sont requis' 
      });
    }

    // Traiter les fichiers uploadés
    const evidence = { photos: [], videos: [] };
    
    if (req.files && req.files.length > 0) {
      req.files.forEach(file => {
        const fileData = {
          url: `/uploads/${file.mimetype.startsWith('image/') ? 'images' : 'videos'}/${file.filename}`,
          description: file.originalname
        };
        
        if (file.mimetype.startsWith('image/')) {
          evidence.photos.push(fileData);
        } else if (file.mimetype.startsWith('video/')) {
          evidence.videos.push(fileData);
        }
      });
    }

    // Créer le signalement
    const reportData = {
      title,
      description,
      category,
      urgency,
      location: parsedLocation,
      isAnonymous,
      evidence
    };

    // Gérer l'utilisateur reporter
    if (isAnonymous === 'true' || isAnonymous === true) {
      // Mode anonyme explicite
      reportData.isAnonymous = true;
    } else if (req.user) {
      // Utilisateur connecté
      reportData.reporter = req.user.id;
      reportData.isAnonymous = false;
    } else {
      // Pas d'utilisateur connecté, forcer le mode anonyme
      reportData.isAnonymous = true;
    }

    const report = new Report(reportData);
    await report.save();

    // Populer les données pour la réponse
    await report.populate('reporter', 'name email');

    res.status(201).json({
      message: 'Signalement créé avec succès',
      report: {
        id: report._id,
        title: report.title,
        description: report.description,
        category: report.category,
        urgency: report.urgency,
        status: report.status,
        location: report.location,
        evidence: report.evidence,
        reporter: report.reporter,
        isAnonymous: report.isAnonymous,
        createdAt: report.createdAt
      }
    });
  } catch (error) {
    console.error('Erreur lors de la création du signalement avec fichiers:', error);
    
    // Nettoyer les fichiers uploadés en cas d'erreur
    if (req.files) cleanupFiles(req.files);
    
    res.status(500).json({ 
      message: 'Erreur serveur lors de la création du signalement',
      error: error.message 
    });
  }
};

module.exports = {
  createReportWithFiles
};