const RestrictedArea = require('../models/RestrictedArea');

// Créer une nouvelle zone interdite
const createRestrictedArea = async (req, res) => {
  try {
    const {
      name,
      description,
      city,
      country = 'Burkina Faso',
      polygon,
      reason = 'security',
      priority = 'medium'
    } = req.body;

    // Validation des données requises
    if (!name || !city || !polygon) {
      return res.status(400).json({
        success: false,
        message: 'Les champs nom, ville et polygone sont requis'
      });
    }

    // Validation du format GeoJSON
    if (!polygon.type || polygon.type !== 'Polygon' || !polygon.coordinates) {
      return res.status(400).json({
        success: false,
        message: 'Le polygone doit être au format GeoJSON Polygon'
      });
    }

    // Vérifier qu'il n'y a pas déjà une zone avec le même nom dans la même ville
    const existingArea = await RestrictedArea.findOne({
      name: { $regex: new RegExp(`^${name}$`, 'i') },
      city: { $regex: new RegExp(`^${city}$`, 'i') },
      isActive: true
    });

    if (existingArea) {
      return res.status(409).json({
        success: false,
        message: 'Une zone interdite avec ce nom existe déjà dans cette ville'
      });
    }

    // Créer la zone interdite
    const restrictedArea = new RestrictedArea({
      name: name.trim(),
      description: description?.trim(),
      city: city.trim(),
      country: country.trim(),
      polygon,
      reason,
      priority,
      createdBy: req.user.id
    });

    await restrictedArea.save();

    // Peupler les informations du créateur
    await restrictedArea.populate('createdBy', 'name email role');

    console.log(`🚫 Nouvelle zone interdite créée:`, {
      id: restrictedArea._id,
      name: restrictedArea.name,
      city: restrictedArea.city,
      area: restrictedArea.area,
      createdBy: req.user.name,
      timestamp: new Date().toISOString()
    });

    res.status(201).json({
      success: true,
      message: 'Zone interdite créée avec succès',
      data: restrictedArea
    });

  } catch (error) {
    console.error('❌ Erreur lors de la création de la zone interdite:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la création de la zone interdite',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Récupérer toutes les zones interdites
const getRestrictedAreas = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      city,
      reason,
      priority,
      isActive,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      bounds // Pour récupérer seulement les zones dans une région spécifique
    } = req.query;

    // Construire le filtre
    const filter = {};
    if (city) filter.city = { $regex: new RegExp(city, 'i') };
    if (reason) filter.reason = reason;
    if (priority) filter.priority = priority;
    if (isActive !== undefined) filter.isActive = isActive === 'true';

    // Si bounds fourni, utiliser la méthode statique appropriée
    if (bounds) {
      try {
        const boundsObj = JSON.parse(bounds);
        const areas = await RestrictedArea.getActiveAreasInBounds(boundsObj);
        return res.json({
          success: true,
          data: {
            areas,
            totalAreas: areas.length
          }
        });
      } catch (boundsError) {
        console.error('Erreur parsing bounds:', boundsError);
      }
    }

    // Options de pagination
    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: {
        path: 'createdBy updatedBy',
        select: 'name email role'
      }
    };

    // Utiliser une méthode de pagination similaire aux autres modèles
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const query = RestrictedArea.find(filter)
      .populate('createdBy updatedBy', 'name email role')
      .sort({ [sortBy]: sortOrder === 'desc' ? -1 : 1 });

    const [areas, totalAreas] = await Promise.all([
      query.skip(skip).limit(parseInt(limit)),
      RestrictedArea.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalAreas / parseInt(limit));

    res.json({
      success: true,
      data: {
        areas,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalAreas,
          hasNextPage: parseInt(page) < totalPages,
          hasPrevPage: parseInt(page) > 1,
        }
      }
    });

  } catch (error) {
    console.error('❌ Erreur lors de la récupération des zones interdites:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la récupération des zones interdites'
    });
  }
};

// Récupérer une zone interdite par ID
const getRestrictedAreaById = async (req, res) => {
  try {
    const { id } = req.params;

    const area = await RestrictedArea.findById(id)
      .populate('createdBy updatedBy', 'name email role');

    if (!area) {
      return res.status(404).json({
        success: false,
        message: 'Zone interdite non trouvée'
      });
    }

    res.json({
      success: true,
      data: area
    });

  } catch (error) {
    console.error('❌ Erreur lors de la récupération de la zone interdite:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la récupération de la zone interdite'
    });
  }
};

// Mettre à jour une zone interdite
const updateRestrictedArea = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    
    // Ajouter l'ID de l'utilisateur qui fait la modification
    updateData.updatedBy = req.user.id;
    updateData.updatedAt = new Date();

    // Si on modifie le nom ou la ville, vérifier l'unicité
    if (updateData.name || updateData.city) {
      const currentArea = await RestrictedArea.findById(id);
      if (!currentArea) {
        return res.status(404).json({
          success: false,
          message: 'Zone interdite non trouvée'
        });
      }

      const checkName = updateData.name || currentArea.name;
      const checkCity = updateData.city || currentArea.city;

      const existingArea = await RestrictedArea.findOne({
        _id: { $ne: id },
        name: { $regex: new RegExp(`^${checkName}$`, 'i') },
        city: { $regex: new RegExp(`^${checkCity}$`, 'i') },
        isActive: true
      });

      if (existingArea) {
        return res.status(409).json({
          success: false,
          message: 'Une zone interdite avec ce nom existe déjà dans cette ville'
        });
      }
    }

    const updatedArea = await RestrictedArea.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    ).populate('createdBy updatedBy', 'name email role');

    if (!updatedArea) {
      return res.status(404).json({
        success: false,
        message: 'Zone interdite non trouvée'
      });
    }

    console.log(`📝 Zone interdite modifiée:`, {
      id: updatedArea._id,
      name: updatedArea.name,
      city: updatedArea.city,
      updatedBy: req.user.name,
      timestamp: new Date().toISOString()
    });

    res.json({
      success: true,
      message: 'Zone interdite mise à jour avec succès',
      data: updatedArea
    });

  } catch (error) {
    console.error('❌ Erreur lors de la mise à jour de la zone interdite:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la mise à jour de la zone interdite'
    });
  }
};

// Supprimer une zone interdite
const deleteRestrictedArea = async (req, res) => {
  try {
    const { id } = req.params;

    const area = await RestrictedArea.findById(id);
    if (!area) {
      return res.status(404).json({
        success: false,
        message: 'Zone interdite non trouvée'
      });
    }

    await RestrictedArea.findByIdAndDelete(id);

    console.log(`🗑️ Zone interdite supprimée:`, {
      id: area._id,
      name: area.name,
      city: area.city,
      deletedBy: req.user.name,
      timestamp: new Date().toISOString()
    });

    res.json({
      success: true,
      message: 'Zone interdite supprimée avec succès'
    });

  } catch (error) {
    console.error('❌ Erreur lors de la suppression de la zone interdite:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la suppression de la zone interdite'
    });
  }
};

// Vérifier si un point est dans une zone interdite
const checkPointInRestrictedArea = async (req, res) => {
  try {
    const { longitude, latitude } = req.body;

    if (typeof longitude !== 'number' || typeof latitude !== 'number') {
      return res.status(400).json({
        success: false,
        message: 'Coordonnées longitude et latitude requises (nombres)'
      });
    }

    // Vérifier les limites géographiques raisonnables
    if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
      return res.status(400).json({
        success: false,
        message: 'Coordonnées géographiques invalides'
      });
    }

    const restrictedArea = await RestrictedArea.isPointInRestrictedArea(longitude, latitude);

    if (restrictedArea) {
      res.json({
        success: true,
        isRestricted: true,
        message: `Cette zone est interdite pour des raisons de ${restrictedArea.reason}`,
        data: {
          area: {
            id: restrictedArea._id,
            name: restrictedArea.name,
            city: restrictedArea.city,
            reason: restrictedArea.reason,
            priority: restrictedArea.priority
          }
        }
      });
    } else {
      res.json({
        success: true,
        isRestricted: false,
        message: 'Cette zone est autorisée pour les signalements'
      });
    }

  } catch (error) {
    console.error('❌ Erreur lors de la vérification de zone interdite:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la vérification de la zone'
    });
  }
};

// Obtenir les statistiques des zones interdites
const getRestrictedAreaStats = async (req, res) => {
  try {
    const stats = await RestrictedArea.getStats();
    
    // Ajouter quelques statistiques supplémentaires
    const recentAreas = await RestrictedArea.find({ isActive: true })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('createdBy', 'name')
      .select('name city createdAt createdBy');

    const citiesWithAreas = await RestrictedArea.aggregate([
      { $match: { isActive: true } },
      { 
        $group: {
          _id: '$city',
          count: { $sum: 1 },
          totalArea: { $sum: '$area' }
        }
      },
      { $sort: { count: -1 } }
    ]);

    res.json({
      success: true,
      data: {
        overview: stats,
        recentAreas,
        citiesWithAreas
      }
    });

  } catch (error) {
    console.error('❌ Erreur lors de la récupération des statistiques:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la récupération des statistiques'
    });
  }
};

// Activer/Désactiver une zone interdite
const toggleRestrictedArea = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'Le paramètre isActive doit être un booléen'
      });
    }

    const area = await RestrictedArea.findByIdAndUpdate(
      id,
      { 
        isActive,
        updatedBy: req.user.id,
        updatedAt: new Date()
      },
      { new: true }
    ).populate('createdBy updatedBy', 'name email');

    if (!area) {
      return res.status(404).json({
        success: false,
        message: 'Zone interdite non trouvée'
      });
    }

    console.log(`🔄 Zone interdite ${isActive ? 'activée' : 'désactivée'}:`, {
      id: area._id,
      name: area.name,
      city: area.city,
      isActive: area.isActive,
      updatedBy: req.user.name,
      timestamp: new Date().toISOString()
    });

    res.json({
      success: true,
      message: `Zone interdite ${isActive ? 'activée' : 'désactivée'} avec succès`,
      data: area
    });

  } catch (error) {
    console.error('❌ Erreur lors du changement de statut de la zone interdite:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors du changement de statut'
    });
  }
};

module.exports = {
  createRestrictedArea,
  getRestrictedAreas,
  getRestrictedAreaById,
  updateRestrictedArea,
  deleteRestrictedArea,
  checkPointInRestrictedArea,
  getRestrictedAreaStats,
  toggleRestrictedArea
};