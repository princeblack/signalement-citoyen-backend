const Report = require('../models/Report');
const User = require('../models/User');
const RestrictedArea = require('../models/RestrictedArea');
const { 
  awardPointsForValidReport,
  deductPointsForRejectedReport,
  awardPointsForReportUpdate 
} = require('./pointsController');
const notificationService = require('../services/notificationService');

const createReport = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      urgency = 'medium',
      location,
      isAnonymous = false,
      evidence
    } = req.body;

    // Validation des données requises
    if (!title || !description || !category || !location) {
      return res.status(400).json({ 
        message: 'Titre, description, catégorie et localisation sont requis' 
      });
    }

    if (!location.latitude || !location.longitude || !location.address) {
      return res.status(400).json({ 
        message: 'Latitude, longitude et adresse sont requis' 
      });
    }

    // 🚫 VÉRIFICATION ZONE INTERDITE - Sécurité renforcée
    try {
      const restrictedArea = await RestrictedArea.isPointInRestrictedArea(
        location.longitude, 
        location.latitude
      );

      if (restrictedArea) {
        // Incrémenter le compteur de signalements bloqués
        await restrictedArea.incrementBlockedReports();

        console.log(`🚫 Signalement bloqué dans zone interdite:`, {
          user: req.user?.name || 'Anonyme',
          location: {
            latitude: location.latitude,
            longitude: location.longitude,
            address: location.address
          },
          restrictedArea: {
            name: restrictedArea.name,
            city: restrictedArea.city,
            reason: restrictedArea.reason,
            priority: restrictedArea.priority
          },
          timestamp: new Date().toISOString()
        });

        return res.status(403).json({
          success: false,
          message: `Il n'est pas possible de faire un signalement dans cette zone pour des raisons de ${restrictedArea.reason === 'security' ? 'sécurité' : restrictedArea.reason}.`,
          isRestricted: true,
          restrictedArea: {
            name: restrictedArea.name,
            city: restrictedArea.city,
            reason: restrictedArea.reason,
            priority: restrictedArea.priority
          },
          code: 'RESTRICTED_AREA'
        });
      }
    } catch (geoError) {
      console.error('❌ Erreur vérification zone interdite:', geoError);
      // On continue si la vérification géographique échoue (ne pas bloquer le signalement)
      console.warn('⚠️ Impossible de vérifier les zones interdites, signalement autorisé par défaut');
    }

    // Transformer location en format GeoJSON
    const geoLocation = {
      type: 'Point',
      coordinates: [location.longitude, location.latitude],
      address: location.address,
      district: location.district,
      city: location.city
    };

    // Créer le signalement
    const reportData = {
      title,
      description,
      category,
      urgency,
      location: geoLocation,
      isAnonymous,
      evidence: evidence || { photos: [], videos: [] }
    };

    // Ajouter le reporter si non anonyme et si utilisateur connecté
    if (!isAnonymous) {
      if (req.user) {
        reportData.reporter = req.user.id;
      } else {
        // Si pas d'utilisateur connecté, forcer le mode anonyme
        reportData.isAnonymous = true;
      }
    }

    const report = new Report(reportData);
    await report.save();

    // Populer les données pour la réponse
    await report.populate('reporter', 'name email');

    // Envoyer des notifications aux utilisateurs à proximité (en arrière-plan)
    if (report.location && report.location.coordinates) {
      setImmediate(() => {
        notificationService.notifyNearbyUsers(
          report.location,
          report.category,
          report._id,
          report.reporter
        );
      });
    }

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
        reporter: report.reporter,
        isAnonymous: report.isAnonymous,
        createdAt: report.createdAt
      }
    });
  } catch (error) {
    console.error('Erreur lors de la création du signalement:', error);
    res.status(500).json({ 
      message: 'Erreur serveur lors de la création du signalement',
      error: error.message 
    });
  }
};

const createReportWithFiles = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      urgency = 'medium',
      location,
      isAnonymous = false,
      confirmDuplicate = false,
      originalReportId = null
    } = req.body;

    // Validation des données requises
    if (!title || !description || !category || !location) {
      return res.status(400).json({ 
        message: 'Titre, description, catégorie et localisation sont requis' 
      });
    }

    // Parser la location si elle est en string
    let parsedLocation;
    try {
      parsedLocation = typeof location === 'string' ? JSON.parse(location) : location;
    } catch (error) {
      return res.status(400).json({ message: 'Format de localisation invalide' });
    }

    if (!parsedLocation.latitude || !parsedLocation.longitude || !parsedLocation.address) {
      return res.status(400).json({ 
        message: 'Latitude, longitude et adresse sont requis' 
      });
    }

    // Transformer location en format GeoJSON
    const geoLocation = {
      type: 'Point',
      coordinates: [parsedLocation.longitude, parsedLocation.latitude],
      address: parsedLocation.address,
      district: parsedLocation.district,
      city: parsedLocation.city
    };

    // Traitement des fichiers uploadés
    const evidence = { photos: [], videos: [] };
    
    if (req.files && req.files.length > 0) {
      req.files.forEach(file => {
        if (file.mimetype.startsWith('image/')) {
          evidence.photos.push({
            url: `/${file.path.replace(/\\/g, '/')}`, // Ajouter le / au début pour l'URL
            description: file.originalname
          });
        } else if (file.mimetype.startsWith('video/')) {
          evidence.videos.push({
            url: `/${file.path.replace(/\\/g, '/')}`,
            description: file.originalname
          });
        }
      });
    }

    // Si c'est une confirmation de doublon
    if (confirmDuplicate && originalReportId) {
      const originalReport = await Report.findById(originalReportId);
      if (!originalReport) {
        return res.status(404).json({ message: 'Signalement original non trouvé' });
      }

      // Ajouter l'utilisateur comme témoin
      if (req.user && !originalReport.isAnonymous) {
        try {
          originalReport.addWitness(req.user.id, {
            photos: evidence.photos,
            videos: evidence.videos,
            comment: description !== originalReport.description ? description : null
          });
          await originalReport.save();

          // Attribuer 3 points pour confirmation de signalement
          if (req.user) {
            try {
              await awardPointsForAdditionalEvidence(req.user.id, originalReportId);
            } catch (pointsError) {
              console.error('Erreur attribution points témoin:', pointsError);
            }
          }

          return res.status(200).json({
            message: 'Témoignage ajouté avec succès',
            type: 'witness_added',
            report: {
              id: originalReport._id,
              title: originalReport.title,
              witnessCount: originalReport.witnessCount,
              witnesses: originalReport.witnesses
            }
          });
        } catch (error) {
          return res.status(400).json({ message: error.message });
        }
      }
    }

    // Créer le nouveau signalement temporaire pour la détection de doublons
    const tempReportData = {
      title,
      description,
      category,
      urgency,
      location: geoLocation,
      isAnonymous: isAnonymous === 'true' || isAnonymous === true,
      evidence
    };

    // Détecter les doublons potentiels avant de créer le signalement
    const potentialDuplicates = await Report.findPotentialDuplicates(tempReportData);

    if (potentialDuplicates.length > 0 && !confirmDuplicate) {
      // Retourner les doublons potentiels pour confirmation
      return res.status(409).json({
        message: 'Signalements similaires détectés',
        type: 'potential_duplicates',
        duplicates: potentialDuplicates.map(dup => ({
          id: dup.report._id,
          title: dup.report.title,
          description: dup.report.description,
          distance: Math.round(dup.distance),
          witnessCount: dup.report.witnessCount,
          createdAt: dup.report.createdAt,
          location: dup.report.location
        }))
      });
    }

    // Créer le signalement (nouveau ou confirmé unique)
    const reportData = tempReportData;

    // Ajouter le reporter si non anonyme et si utilisateur connecté
    if (!reportData.isAnonymous && req.user) {
      reportData.reporter = req.user.id;
    } else {
      reportData.isAnonymous = true;
    }

    const report = new Report(reportData);
    await report.save();

    // Populer les données pour la réponse
    await report.populate('reporter', 'name email');

    // Envoyer des notifications aux utilisateurs à proximité (en arrière-plan)
    if (report.location && report.location.coordinates) {
      setImmediate(() => {
        notificationService.notifyNearbyUsers(
          report.location,
          report.category,
          report._id,
          report.reporter
        );
      });
    }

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
    res.status(500).json({ 
      message: 'Erreur serveur lors de la création du signalement',
      error: error.message 
    });
  }
};

const getReports = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      category,
      status,
      urgency,
      latitude,
      longitude,
      radius = 10000 // 10km par défaut
    } = req.query;

    const filter = {};
    
    // Filtres
    if (category) filter.category = category;
    if (status) filter.status = status;
    if (urgency) filter.urgency = urgency;

    // Filtre géographique si coordonnées fournies
    if (latitude && longitude) {
      filter.location = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(longitude), parseFloat(latitude)]
          },
          $maxDistance: parseInt(radius)
        }
      };
    }

    const reports = await Report.find(filter)
      .populate('reporter', 'name')
      .populate('assignedTo.agent', 'name')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Report.countDocuments(filter);

    res.json({
      reports: reports.map(report => ({
        id: report._id,
        title: report.title,
        description: report.description,
        category: report.category,
        urgency: report.urgency,
        status: report.status,
        location: report.location,
        evidence: report.evidence,
        reporter: report.isAnonymous ? null : report.reporter,
        isAnonymous: report.isAnonymous,
        assignedTo: report.assignedTo,
        createdAt: report.createdAt,
        updatedAt: report.updatedAt
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des signalements:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

const getReportById = async (req, res) => {
  try {
    const report = await Report.findById(req.params.id)
      .populate('reporter', 'name email phone')
      .populate('assignedTo.agent', 'name email phone')
      .populate('updates.updatedBy', 'name role')
      .populate('witnesses.user', 'name email')
      .populate('originalReport', 'title description location witnessCount');

    if (!report) {
      return res.status(404).json({ message: 'Signalement non trouvé' });
    }

    // Déterminer le niveau d'accès
    const isOwner = report.reporter && report.reporter._id.toString() === req.user.id;
    const isAdmin = req.user.role === 'admin';
    const isAgent = req.user.role === 'agent';
    const isAnonymous = report.isAnonymous;
    
    // Tous les utilisateurs peuvent voir les signalements, mais avec des niveaux d'info différents
    const canSeeFullDetails = isOwner || isAdmin || isAgent;
    const canSeeReporterInfo = canSeeFullDetails && !isAnonymous;

    res.json({
      report: {
        id: report._id,
        title: report.title,
        description: report.description,
        category: report.category,
        urgency: report.urgency,
        status: report.status,
        location: report.location,
        evidence: report.evidence,
        // Masquer les infos du reporter sauf si autorisé
        reporter: canSeeReporterInfo ? report.reporter : null,
        isAnonymous: report.isAnonymous,
        // Masquer les infos sensibles si pas propriétaire/admin/agent
        assignedTo: canSeeFullDetails ? report.assignedTo : { service: report.assignedTo?.service },
        updates: canSeeFullDetails ? report.updates : report.updates.map(update => ({
          message: update.message,
          status: update.status,
          createdAt: update.createdAt
          // Masquer updatedBy
        })),
        resolution: canSeeFullDetails ? report.resolution : (report.resolution ? {
          description: report.resolution.description,
          resolvedAt: report.resolution.resolvedAt
          // Masquer resolvedBy et evidence
        } : null),
        // Données publiques pour doublons
        isDuplicate: report.isDuplicate,
        originalReport: report.originalReport,
        witnessCount: report.witnessCount,
        witnesses: canSeeFullDetails ? report.witnesses : report.witnesses.map(witness => ({
          confirmedAt: witness.confirmedAt,
          additionalEvidence: witness.additionalEvidence
          // Masquer user
        })),
        createdAt: report.createdAt,
        updatedAt: report.updatedAt,
        // Indicateur du niveau d'accès pour le frontend
        viewLevel: canSeeFullDetails ? 'full' : 'public'
      }
    });
  } catch (error) {
    console.error('Erreur lors de la récupération du signalement:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

const updateReportStatus = async (req, res) => {
  try {
    const { status, message } = req.body;
    const reportId = req.params.id;

    const report = await Report.findById(reportId);
    if (!report) {
      return res.status(404).json({ message: 'Signalement non trouvé' });
    }

    // Vérifier les permissions
    const canUpdate = 
      req.user.role === 'admin' ||
      req.user.role === 'agent' ||
      (report.assignedTo.agent && report.assignedTo.agent.toString() === req.user.id);

    if (!canUpdate) {
      return res.status(403).json({ message: 'Non autorisé à modifier ce signalement' });
    }

    const previousStatus = report.status;

    // Mettre à jour le statut
    report.status = status;
    
    // Ajouter une mise à jour
    report.updates.push({
      message: message || `Statut changé en ${status}`,
      status,
      updatedBy: req.user.id
    });

    await report.save();

    // Gestion des points selon le changement de statut
    if (report.reporter && !report.isAnonymous) {
      try {
        if (status === 'resolved' && previousStatus !== 'resolved') {
          // +10 points pour signalement accepté et résolu
          await awardPointsForValidReport(report.reporter, reportId);
          
          // Notification spéciale pour résolution
          setImmediate(() => {
            notificationService.notifyReportResolved(reportId, report.title, report.reporter);
          });
        } else if (status === 'rejected' && previousStatus !== 'rejected') {
          // -15 points pour signalement rejeté
          await deductPointsForRejectedReport(report.reporter, reportId);
        }
      } catch (pointsError) {
        console.error('Erreur lors de l\'attribution des points:', pointsError);
        // Ne pas empêcher la mise à jour du statut si l'attribution des points échoue
      }
    }

    // Notification pour tout changement de statut
    if (report.reporter && !report.isAnonymous && status !== previousStatus) {
      console.log('🔔 Envoi notification changement statut:', {
        reportId,
        title: report.title,
        status,
        previousStatus,
        reporterId: report.reporter
      });
      
      setImmediate(() => {
        notificationService.notifyReportStatusChange(reportId, report.title, status, report.reporter);
      });
    } else {
      console.log('❌ Notification non envoyée:', {
        hasReporter: !!report.reporter,
        isAnonymous: report.isAnonymous,
        statusChanged: status !== previousStatus,
        status,
        previousStatus
      });
    }

    res.json({
      message: 'Statut mis à jour avec succès',
      report: {
        id: report._id,
        status: report.status,
        updates: report.updates
      }
    });
  } catch (error) {
    console.error('Erreur lors de la mise à jour du statut:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

const assignReport = async (req, res) => {
  try {
    const { agentId, service } = req.body;
    const reportId = req.params.id;

    // Vérifier que l'utilisateur est admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Accès administrateur requis' });
    }

    const report = await Report.findById(reportId);
    if (!report) {
      return res.status(404).json({ message: 'Signalement non trouvé' });
    }

    // Vérifier que l'agent existe
    if (agentId) {
      const agent = await User.findById(agentId);
      if (!agent || agent.role !== 'agent') {
        return res.status(400).json({ message: 'Agent non trouvé ou invalide' });
      }
    }

    // Assigner le signalement
    report.assignedTo = {
      agent: agentId,
      service,
      assignedAt: new Date()
    };
    report.status = 'assigned';

    // Ajouter une mise à jour
    report.updates.push({
      message: `Signalement assigné${agentId ? ' à un agent' : ''}${service ? ` - Service: ${service}` : ''}`,
      status: 'assigned',
      updatedBy: req.user.id
    });

    await report.save();

    // Notification d'assignation
    if (report.reporter && !report.isAnonymous) {
      setImmediate(() => {
        notificationService.notifyReportAssigned(reportId, report.title, service, report.reporter);
      });
    }

    res.json({
      message: 'Signalement assigné avec succès',
      report: {
        id: report._id,
        assignedTo: report.assignedTo,
        status: report.status
      }
    });
  } catch (error) {
    console.error('Erreur lors de l\'assignation:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

const getUserReports = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10,
      status,
      category,
      urgency,
      dateFrom,
      dateTo 
    } = req.query;

    // Construire le filtre de base
    const filter = { reporter: req.user.id };
    
    // Ajouter les filtres optionnels
    if (status) filter.status = status;
    if (category) filter.category = category;
    if (urgency) filter.urgency = urgency;
    
    // Filtre par date
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) filter.createdAt.$gte = new Date(dateFrom);
      if (dateTo) filter.createdAt.$lte = new Date(dateTo);
    }

    const reports = await Report.find(filter)
      .populate('assignedTo.agent', 'name')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Report.countDocuments(filter);

    res.json({
      reports: reports.map(report => ({
        id: report._id,
        title: report.title,
        description: report.description,
        category: report.category,
        urgency: report.urgency,
        status: report.status,
        location: report.location,
        evidence: report.evidence,
        assignedTo: report.assignedTo,
        createdAt: report.createdAt,
        updatedAt: report.updatedAt
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des signalements utilisateur:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

const updateReport = async (req, res) => {
  try {
    const reportId = req.params.id;
    const { title, description, category, urgency, location } = req.body;
    
    console.log('Tentative de mise à jour du signalement ID:', reportId);
    console.log('Données reçues:', { title, description, category, urgency, location });
    console.log('Utilisateur demandeur:', req.user?.id);

    const report = await Report.findById(reportId);
    if (!report) {
      console.log('Signalement non trouvé pour ID:', reportId);
      return res.status(404).json({ message: 'Signalement non trouvé' });
    }

    console.log('Signalement trouvé:', {
      id: report._id,
      reporter: report.reporter,
      status: report.status
    });

    // Vérifier les permissions - seulement le reporter peut modifier et seulement si en attente
    const canUpdate = 
      report.reporter && 
      report.reporter.toString() === req.user.id &&
      report.status === 'pending';

    console.log('Vérification permissions:', {
      hasReporter: !!report.reporter,
      reporterMatch: report.reporter?.toString() === req.user.id,
      isPending: report.status === 'pending',
      canUpdate
    });

    if (!canUpdate) {
      console.log('Permission refusée pour la modification');
      return res.status(403).json({ 
        message: 'Vous ne pouvez modifier que vos propres signalements en attente' 
      });
    }

    // Valider les données requises
    if (!title || !description || !category || !location) {
      return res.status(400).json({ 
        message: 'Titre, description, catégorie et localisation sont requis' 
      });
    }

    // Mettre à jour les champs
    const updatedData = {
      title: title.trim(),
      description: description.trim(),
      category,
      urgency: urgency || 'medium',
      location,
      updatedAt: new Date()
    };

    console.log('Données à mettre à jour:', updatedData);

    const updatedReport = await Report.findByIdAndUpdate(
      reportId,
      updatedData,
      { new: true, runValidators: true }
    ).populate('reporter', 'name email')
     .populate('assignedTo.agent', 'name');

    if (!updatedReport) {
      console.log('Échec de la mise à jour');
      return res.status(500).json({ message: 'Erreur lors de la mise à jour' });
    }

    console.log('Signalement mis à jour avec succès:', reportId);

    // Attribuer des points pour la mise à jour du signalement (+3 points)
    if (updatedReport.reporter && !updatedReport.isAnonymous) {
      try {
        await awardPointsForReportUpdate(updatedReport.reporter, reportId);
      } catch (pointsError) {
        console.error('Erreur lors de l\'attribution des points pour mise à jour:', pointsError);
        // Ne pas empêcher la mise à jour si l'attribution des points échoue
      }
    }

    res.json({
      message: 'Signalement modifié avec succès',
      report: {
        id: updatedReport._id,
        title: updatedReport.title,
        description: updatedReport.description,
        category: updatedReport.category,
        urgency: updatedReport.urgency,
        status: updatedReport.status,
        location: updatedReport.location,
        evidence: updatedReport.evidence,
        reporter: updatedReport.reporter,
        isAnonymous: updatedReport.isAnonymous,
        assignedTo: updatedReport.assignedTo,
        createdAt: updatedReport.createdAt,
        updatedAt: updatedReport.updatedAt
      }
    });
  } catch (error) {
    console.error('Erreur lors de la modification du signalement:', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
};

const confirmExistingReport = async (req, res) => {
  try {
    const reportId = req.params.id;
    const { additionalEvidence, comment } = req.body;

    if (!req.user) {
      return res.status(401).json({ message: 'Authentification requise' });
    }

    const report = await Report.findById(reportId);
    if (!report) {
      return res.status(404).json({ message: 'Signalement non trouvé' });
    }

    if (report.isDuplicate) {
      return res.status(400).json({ message: 'Ce signalement est déjà un doublon' });
    }

    try {
      report.addWitness(req.user.id, {
        photos: additionalEvidence?.photos || [],
        videos: additionalEvidence?.videos || [],
        comment: comment || null
      });
      await report.save();

      // Attribuer 3 points pour confirmation de signalement
      try {
        await awardPointsForAdditionalEvidence(req.user.id, reportId);
      } catch (pointsError) {
        console.error('Erreur attribution points témoin:', pointsError);
      }

      res.json({
        message: 'Signalement confirmé avec succès',
        report: {
          id: report._id,
          witnessCount: report.witnessCount,
          witnesses: report.witnesses
        }
      });
    } catch (error) {
      res.status(400).json({ message: error.message });
    }
  } catch (error) {
    console.error('Erreur lors de la confirmation du signalement:', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
};

const getNearbyActiveReports = async (req, res) => {
  try {
    const {
      latitude,
      longitude,
      radius = 200 // 200 mètres par défaut
    } = req.query;

    // Validation des coordonnées
    if (!latitude || !longitude) {
      return res.status(400).json({ 
        message: 'Latitude et longitude sont requises' 
      });
    }

    // Filtre pour signalements en cours (pending, assigned, in_progress)
    const activeStatuses = ['pending', 'assigned', 'in_progress'];

    const filter = {
      status: { $in: activeStatuses },
      location: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(longitude), parseFloat(latitude)]
          },
          $maxDistance: parseInt(radius)
        }
      }
    };

    const reports = await Report.find(filter)
      .populate('reporter', 'name')
      .populate('assignedTo.agent', 'name')
      .sort({ createdAt: -1 })
      .limit(10); // Limiter à 10 signalements

    res.json({
      reports: reports.map(report => ({
        id: report._id,
        title: report.title,
        description: report.description,
        category: report.category,
        urgency: report.urgency,
        status: report.status,
        location: report.location,
        evidence: report.evidence,
        reporter: report.isAnonymous ? null : report.reporter,
        isAnonymous: report.isAnonymous,
        assignedTo: report.assignedTo,
        createdAt: report.createdAt,
        updatedAt: report.updatedAt
      }))
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des signalements en cours à proximité:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

const deleteReport = async (req, res) => {
  try {
    const reportId = req.params.id;
    console.log('Tentative de suppression du signalement ID:', reportId);
    console.log('Utilisateur demandeur:', req.user?.id);

    const report = await Report.findById(reportId);
    if (!report) {
      console.log('Signalement non trouvé pour ID:', reportId);
      return res.status(404).json({ message: 'Signalement non trouvé' });
    }

    console.log('Signalement trouvé:', {
      id: report._id,
      reporter: report.reporter,
      status: report.status
    });

    // Vérifier les permissions - seulement le reporter peut supprimer et seulement si en attente
    const canDelete = 
      report.reporter && 
      report.reporter.toString() === req.user.id &&
      report.status === 'pending';

    console.log('Vérification permissions:', {
      hasReporter: !!report.reporter,
      reporterMatch: report.reporter?.toString() === req.user.id,
      isPending: report.status === 'pending',
      canDelete
    });

    if (!canDelete) {
      console.log('Permission refusée pour la suppression');
      return res.status(403).json({ 
        message: 'Vous ne pouvez supprimer que vos propres signalements en attente' 
      });
    }

    // Supprimer les fichiers associés si nécessaire
    // TODO: Implémenter la suppression des fichiers du système de fichiers

    await Report.findByIdAndDelete(reportId);
    console.log('Signalement supprimé avec succès:', reportId);

    res.json({
      message: 'Signalement supprimé avec succès'
    });
  } catch (error) {
    console.error('Erreur lors de la suppression du signalement:', error);
    res.status(500).json({ message: 'Erreur serveur', error: error.message });
  }
};

module.exports = {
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
};