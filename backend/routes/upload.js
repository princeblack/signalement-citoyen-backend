const express = require('express');
const router = express.Router();
const { upload, handleUploadErrors } = require('../middleware/upload');
const { authMiddleware } = require('../middleware/auth');
const path = require('path');

// Route pour l'upload de fichiers multiples
router.post('/files', 
  authMiddleware,
  upload.array('files', 10), // Accepte jusqu'à 10 fichiers avec le champ 'files'
  handleUploadErrors,
  (req, res) => {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          message: 'Aucun fichier reçu'
        });
      }

      // Traiter les fichiers uploadés
      const uploadedFiles = req.files.map(file => ({
        filename: file.filename,
        originalName: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        url: `/uploads/${file.mimetype.startsWith('image/') ? 'images' : 'videos'}/${file.filename}`
      }));

      res.json({
        message: 'Fichiers uploadés avec succès',
        files: uploadedFiles
      });
    } catch (error) {
      console.error('Erreur upload:', error);
      res.status(500).json({
        message: 'Erreur serveur lors de l\'upload'
      });
    }
  }
);

// Route pour l'upload d'une seule image
router.post('/image',
  authMiddleware,
  upload.single('image'),
  handleUploadErrors,
  (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          message: 'Aucune image reçue'
        });
      }

      const uploadedFile = {
        filename: req.file.filename,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        url: `/uploads/images/${req.file.filename}`
      };

      res.json({
        message: 'Image uploadée avec succès',
        file: uploadedFile
      });
    } catch (error) {
      console.error('Erreur upload image:', error);
      res.status(500).json({
        message: 'Erreur serveur lors de l\'upload de l\'image'
      });
    }
  }
);

module.exports = router;