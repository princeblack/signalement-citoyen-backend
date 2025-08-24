const express = require('express');
const router = express.Router();
const { 
  addPoints, 
  getUserPointsAndBadge, 
  getLeaderboard 
} = require('../controllers/pointsController');
const { authMiddleware } = require('../middleware/auth');

// Route pour ajouter des points manuellement (admin uniquement)
router.post('/add', authMiddleware, addPoints);

// Route pour récupérer les points et badge de l'utilisateur connecté
router.get('/me', authMiddleware, getUserPointsAndBadge);

// Route pour récupérer les points et badge d'un utilisateur spécifique
router.get('/user/:userId', authMiddleware, getUserPointsAndBadge);

// Route pour récupérer le classement des utilisateurs
router.get('/leaderboard', authMiddleware, getLeaderboard);

module.exports = router;