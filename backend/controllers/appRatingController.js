const AppRating = require('../models/AppRating');
const User = require('../models/User');

// Créer une nouvelle évaluation d'application
const createAppRating = async (req, res) => {
  try {
    const {
      rating,
      feedback,
      improvementSuggestions,
      sessionInfo,
      actions
    } = req.body;

    // Validation des champs requis
    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Une note entre 1 et 5 étoiles est requise'
      });
    }

    // Vérifier si l'utilisateur a déjà évalué l'application
    if (req.user) {
      const existingRating = await AppRating.findOne({ user: req.user.id });
      if (existingRating) {
        // Mettre à jour l'évaluation existante
        existingRating.rating = rating;
        existingRating.feedback = feedback?.trim() || '';
        existingRating.improvementSuggestions = improvementSuggestions || [];
        
        if (sessionInfo) {
          existingRating.sessionInfo = {
            ...existingRating.sessionInfo,
            ...sessionInfo,
            timestamp: new Date()
          };
        }

        await existingRating.save();

        return res.json({
          success: true,
          message: 'Évaluation mise à jour avec succès',
          data: {
            id: existingRating._id,
            rating: existingRating.rating,
            isUpdate: true
          }
        });
      }
    }

    // Préparer les données de l'évaluation
    const ratingData = {
      rating,
      feedback: feedback?.trim() || '',
      improvementSuggestions: improvementSuggestions || [],
      source: 'in_app'
    };

    // Informations utilisateur
    if (req.user) {
      ratingData.user = req.user.id;
      ratingData.userName = req.user.name;
      ratingData.userRole = req.user.role;
      ratingData.isAnonymous = false;
    } else {
      ratingData.isAnonymous = true;
      ratingData.userName = 'Utilisateur anonyme';
    }

    // Informations de session
    if (sessionInfo) {
      ratingData.sessionInfo = {
        platform: sessionInfo.platform || 'unknown',
        appVersion: sessionInfo.appVersion || '1.0.0',
        deviceModel: sessionInfo.deviceModel,
        osVersion: sessionInfo.osVersion,
        timestamp: new Date(),
        userAgent: req.get('User-Agent'),
        timezone: sessionInfo.timezone || 'UTC'
      };
    }

    // Actions initiales (si l'utilisateur a fait des actions avant de soumettre)
    if (actions && Array.isArray(actions)) {
      ratingData.actions = actions.map(action => ({
        type: action.type,
        details: action.details || '',
        performedAt: action.performedAt || new Date()
      }));
    }

    // Créer l'évaluation
    const appRating = new AppRating(ratingData);
    await appRating.save();

    // Log pour monitoring
    console.log(`⭐ Nouvelle évaluation d'application:`, {
      id: appRating._id,
      rating: appRating.rating,
      hasUser: !!req.user,
      platform: appRating.sessionInfo?.platform,
      timestamp: new Date().toISOString()
    });

    res.status(201).json({
      success: true,
      message: 'Évaluation enregistrée avec succès',
      data: {
        id: appRating._id,
        rating: appRating.rating,
        createdAt: appRating.createdAt
      }
    });

  } catch (error) {
    console.error('❌ Erreur lors de la création de l\'évaluation:', error);
    
    if (error.code === 11000) {
      // Erreur de duplication - l'utilisateur a déjà évalué
      return res.status(409).json({
        success: false,
        message: 'Vous avez déjà évalué cette application. Vous pouvez mettre à jour votre évaluation.'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de l\'enregistrement de l\'évaluation'
    });
  }
};

// Récupérer les statistiques d'évaluation
const getRatingStats = async (req, res) => {
  try {
    const [
      averageRating,
      ratingsByPlatform,
      improvementSuggestions,
      recentFeedback
    ] = await Promise.all([
      AppRating.getAverageRating(),
      AppRating.getRatingsByPlatform(),
      AppRating.getImprovementSuggestions(),
      AppRating.getRecentFeedback(5)
    ]);

    const stats = {
      overview: averageRating[0] || {
        averageRating: 0,
        totalRatings: 0,
        fiveStars: 0,
        fourStars: 0,
        threeStars: 0,
        twoStars: 0,
        oneStar: 0
      },
      byPlatform: ratingsByPlatform,
      improvementSuggestions: improvementSuggestions,
      recentFeedback: recentFeedback
    };

    res.json({
      success: true,
      data: stats
    });

  } catch (error) {
    console.error('❌ Erreur lors de la récupération des statistiques:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la récupération des statistiques'
    });
  }
};

// Récupérer toutes les évaluations (admin)
const getAllRatings = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      rating,
      platform,
      hasReview,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Construire le filtre
    const filter = {
      'flags.isSpam': { $ne: true }
    };
    
    if (rating) filter.rating = parseInt(rating);
    if (platform) filter['sessionInfo.platform'] = platform;
    if (hasReview === 'true') filter.feedback = { $exists: true, $ne: '' };
    if (hasReview === 'false') filter.$or = [
      { feedback: { $exists: false } },
      { feedback: '' }
    ];

    // Options de pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

    const [ratings, totalCount] = await Promise.all([
      AppRating.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .populate('user', 'name email role')
        .populate('response.respondedBy', 'name'),
      AppRating.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalCount / parseInt(limit));

    res.json({
      success: true,
      data: {
        ratings,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          totalCount,
          totalPages,
          hasNextPage: parseInt(page) < totalPages,
          hasPrevPage: parseInt(page) > 1
        }
      }
    });

  } catch (error) {
    console.error('❌ Erreur lors de la récupération des évaluations:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la récupération des évaluations'
    });
  }
};

// Répondre à une évaluation (admin)
const respondToRating = async (req, res) => {
  try {
    const { id } = req.params;
    const { message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Un message de réponse est requis'
      });
    }

    const rating = await AppRating.findById(id);
    if (!rating) {
      return res.status(404).json({
        success: false,
        message: 'Évaluation introuvable'
      });
    }

    await rating.respondToRating(message.trim(), req.user.id);

    res.json({
      success: true,
      message: 'Réponse ajoutée avec succès',
      data: {
        id: rating._id,
        response: rating.response
      }
    });

  } catch (error) {
    console.error('❌ Erreur lors de la réponse à l\'évaluation:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la réponse à l\'évaluation'
    });
  }
};

// Signaler une évaluation comme inappropriée (admin)
const flagRating = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason, isSpam = false } = req.body;

    const rating = await AppRating.findById(id);
    if (!rating) {
      return res.status(404).json({
        success: false,
        message: 'Évaluation introuvable'
      });
    }

    if (isSpam) {
      rating.flags.isSpam = true;
    } else {
      await rating.flagAsInappropriate(req.user.id, reason);
    }

    await rating.save();

    res.json({
      success: true,
      message: `Évaluation marquée comme ${isSpam ? 'spam' : 'inappropriée'}`,
      data: {
        id: rating._id,
        flags: rating.flags
      }
    });

  } catch (error) {
    console.error('❌ Erreur lors du signalement de l\'évaluation:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors du signalement de l\'évaluation'
    });
  }
};

// Enregistrer une action utilisateur (redirection store, partage, etc.)
const recordAction = async (req, res) => {
  try {
    const { id } = req.params;
    const { actionType, details } = req.body;

    const validActions = ['store_redirect', 'share', 'follow_up'];
    if (!validActions.includes(actionType)) {
      return res.status(400).json({
        success: false,
        message: 'Type d\'action invalide'
      });
    }

    const rating = await AppRating.findById(id);
    if (!rating) {
      return res.status(404).json({
        success: false,
        message: 'Évaluation introuvable'
      });
    }

    await rating.addAction(actionType, details);

    res.json({
      success: true,
      message: 'Action enregistrée avec succès'
    });

  } catch (error) {
    console.error('❌ Erreur lors de l\'enregistrement de l\'action:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de l\'enregistrement de l\'action'
    });
  }
};

// Supprimer une évaluation (admin)
const deleteRating = async (req, res) => {
  try {
    const { id } = req.params;

    const rating = await AppRating.findById(id);
    if (!rating) {
      return res.status(404).json({
        success: false,
        message: 'Évaluation introuvable'
      });
    }

    await AppRating.findByIdAndDelete(id);

    res.json({
      success: true,
      message: 'Évaluation supprimée avec succès'
    });

  } catch (error) {
    console.error('❌ Erreur lors de la suppression de l\'évaluation:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la suppression de l\'évaluation'
    });
  }
};

module.exports = {
  createAppRating,
  getRatingStats,
  getAllRatings,
  respondToRating,
  flagRating,
  recordAction,
  deleteRating
};