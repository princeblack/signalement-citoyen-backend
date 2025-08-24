const ProblemReport = require('../models/ProblemReport');
const User = require('../models/User');

// Créer un nouveau rapport de problème
const createProblemReport = async (req, res) => {
  try {
    const {
      category,
      title,
      description,
      steps,
      expectedResult,
      actualResult,
      priority,
      includeUserInfo,
      includeDeviceInfo,
      deviceInfo,
      contactInfo
    } = req.body;

    // Validation des champs requis
    if (!category || !title || !description) {
      return res.status(400).json({
        success: false,
        message: 'Les champs catégorie, titre et description sont obligatoires'
      });
    }

    // Préparer les données du rapport
    const reportData = {
      category,
      title: title.trim(),
      description: description.trim(),
      priority: priority || 'medium',
      includeUserInfo: includeUserInfo !== false, // Par défaut true
      includeDeviceInfo: includeDeviceInfo !== false, // Par défaut true
    };

    // Ajouter les détails techniques si fournis
    if (steps) reportData.steps = steps.trim();
    if (expectedResult) reportData.expectedResult = expectedResult.trim();
    if (actualResult) reportData.actualResult = actualResult.trim();

    // Gestion des informations utilisateur selon les préférences de confidentialité
    if (req.user && includeUserInfo !== false) {
      reportData.user = req.user.id;
      reportData.userName = req.user.name;
      reportData.userEmail = req.user.email;
      reportData.userRole = req.user.role;
      reportData.accountCreated = req.user.createdAt;
    } else {
      // Mode anonyme ou utilisateur non connecté
      reportData.isAnonymous = true;
      reportData.userName = 'Utilisateur anonyme';
    }

    // Gestion des informations de l'appareil selon les préférences
    if (includeDeviceInfo !== false && deviceInfo) {
      reportData.deviceInfo = {
        platform: deviceInfo.platform,
        os: deviceInfo.os,
        osVersion: deviceInfo.osVersion,
        appVersion: deviceInfo.appVersion,
        deviceModel: deviceInfo.deviceModel,
        screenResolution: deviceInfo.screenResolution
      };
    }

    // Informations de session
    reportData.sessionInfo = {
      timestamp: new Date(),
      userIpAddress: req.ip || req.connection.remoteAddress,
      userAgent: req.get('User-Agent'),
      appLanguage: req.get('Accept-Language') || 'fr',
      timezone: req.body.timezone || 'UTC'
    };

    // Informations de contact si l'utilisateur souhaite être recontacté
    if (contactInfo && contactInfo.contactPermission) {
      reportData.contactInfo = {
        preferredMethod: contactInfo.preferredMethod || 'email',
        contactValue: contactInfo.contactValue,
        contactPermission: true
      };
    }

    // Créer le rapport
    const problemReport = new ProblemReport(reportData);
    await problemReport.save();

    // Log pour monitoring
    console.log(`📋 Nouveau rapport de problème créé:`, {
      id: problemReport._id,
      category: problemReport.category,
      priority: problemReport.priority,
      isAnonymous: problemReport.isAnonymous,
      timestamp: new Date().toISOString()
    });

    res.status(201).json({
      success: true,
      message: 'Rapport de problème créé avec succès',
      data: {
        id: problemReport._id,
        category: problemReport.category,
        title: problemReport.title,
        priority: problemReport.priority,
        status: problemReport.status,
        createdAt: problemReport.createdAt
      }
    });

  } catch (error) {
    console.error('❌ Erreur lors de la création du rapport de problème:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la création du rapport'
    });
  }
};

// Récupérer les rapports de problèmes (pour l'admin)
const getProblemReports = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      category,
      priority,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Construire le filtre
    const filter = {};
    if (status) filter.status = status;
    if (category) filter.category = category;
    if (priority) filter.priority = priority;

    // Options de pagination
    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: {
        path: 'user',
        select: 'name email role'
      }
    };

    const reports = await ProblemReport.paginate(filter, options);

    res.json({
      success: true,
      data: reports
    });

  } catch (error) {
    console.error('❌ Erreur lors de la récupération des rapports:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la récupération des rapports'
    });
  }
};

// Récupérer un rapport spécifique
const getProblemReportById = async (req, res) => {
  try {
    const { id } = req.params;

    const report = await ProblemReport.findById(id)
      .populate('user', 'name email role')
      .populate('resolution.resolvedBy', 'name email');

    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Rapport de problème introuvable'
      });
    }

    res.json({
      success: true,
      data: report
    });

  } catch (error) {
    console.error('❌ Erreur lors de la récupération du rapport:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la récupération du rapport'
    });
  }
};

// Mettre à jour le statut d'un rapport (admin seulement)
const updateProblemReportStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, internalNote, resolutionNote } = req.body;

    const report = await ProblemReport.findById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Rapport de problème introuvable'
      });
    }

    // Mettre à jour le statut
    if (status) {
      report.status = status;
      
      // Si résolu, ajouter les informations de résolution
      if (status === 'resolved' || status === 'closed') {
        report.resolution = {
          resolvedBy: req.user.id,
          resolutionNote: resolutionNote || 'Problème résolu',
          resolvedAt: new Date()
        };
      }
    }

    // Ajouter une note interne si fournie
    if (internalNote) {
      report.internalNotes.push({
        author: req.user.id,
        note: internalNote,
        createdAt: new Date()
      });
    }

    await report.save();

    res.json({
      success: true,
      message: 'Rapport mis à jour avec succès',
      data: {
        id: report._id,
        status: report.status,
        updatedAt: report.updatedAt
      }
    });

  } catch (error) {
    console.error('❌ Erreur lors de la mise à jour du rapport:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la mise à jour du rapport'
    });
  }
};

// Obtenir les statistiques des rapports (admin)
const getProblemReportsStats = async (req, res) => {
  try {
    const [
      totalReports,
      openReports,
      resolvedReports,
      categoryStats,
      priorityStats,
      recentReports
    ] = await Promise.all([
      ProblemReport.countDocuments(),
      ProblemReport.countDocuments({ 
        status: { $in: ['new', 'acknowledged', 'in_progress'] }
      }),
      ProblemReport.countDocuments({ 
        status: { $in: ['resolved', 'closed'] }
      }),
      ProblemReport.getStatsByCategory(),
      ProblemReport.aggregate([
        {
          $group: {
            _id: '$priority',
            count: { $sum: 1 }
          }
        }
      ]),
      ProblemReport.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .select('category title priority status createdAt')
    ]);

    const stats = {
      overview: {
        total: totalReports,
        open: openReports,
        resolved: resolvedReports,
        resolutionRate: totalReports > 0 ? ((resolvedReports / totalReports) * 100).toFixed(1) : 0
      },
      byCategory: categoryStats,
      byPriority: priorityStats,
      recent: recentReports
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

// Supprimer un rapport (admin seulement)
const deleteProblemReport = async (req, res) => {
  try {
    const { id } = req.params;

    const report = await ProblemReport.findById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Rapport de problème introuvable'
      });
    }

    await ProblemReport.findByIdAndDelete(id);

    res.json({
      success: true,
      message: 'Rapport supprimé avec succès'
    });

  } catch (error) {
    console.error('❌ Erreur lors de la suppression du rapport:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la suppression du rapport'
    });
  }
};

// Anonymiser un rapport (RGPD compliance)
const anonymizeProblemReport = async (req, res) => {
  try {
    const { id } = req.params;

    const report = await ProblemReport.findById(id);
    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Rapport de problème introuvable'
      });
    }

    await report.anonymize();

    res.json({
      success: true,
      message: 'Rapport anonymisé avec succès'
    });

  } catch (error) {
    console.error('❌ Erreur lors de l\'anonymisation du rapport:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de l\'anonymisation du rapport'
    });
  }
};

module.exports = {
  createProblemReport,
  getProblemReports,
  getProblemReportById,
  updateProblemReportStatus,
  getProblemReportsStats,
  deleteProblemReport,
  anonymizeProblemReport
};