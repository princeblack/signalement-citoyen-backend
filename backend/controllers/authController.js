const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

const register = async (req, res) => {
  try {
    const { name, email, password, phone, role = 'citizen', loginType = 'email' } = req.body;

    // Validation des données de base
    if (!name || !password) {
      return res.status(400).json({ message: 'Nom et mot de passe sont requis' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Le mot de passe doit contenir au moins 6 caractères' });
    }

    // Validation selon le type de connexion
    if (loginType === 'email') {
      if (!email) {
        return res.status(400).json({ message: 'Email est requis pour ce type d\'inscription' });
      }
      if (!email.includes('@')) {
        return res.status(400).json({ message: 'Veuillez entrer un email valide' });
      }
      // Vérifier si l'email existe déjà
      const existingEmailUser = await User.findOne({ email });
      if (existingEmailUser) {
        return res.status(400).json({ message: 'Un utilisateur avec cet email existe déjà' });
      }
    } else if (loginType === 'phone') {
      if (!phone) {
        return res.status(400).json({ message: 'Numéro de téléphone est requis pour ce type d\'inscription' });
      }
      // Validation du numéro de téléphone burkinabè
      const phoneRegex = /^(\+226|00226|226)?[0-9]{8}$/;
      if (!phoneRegex.test(phone.replace(/\s/g, ''))) {
        return res.status(400).json({ message: 'Numéro de téléphone invalide. Format attendu: +226XXXXXXXX ou XXXXXXXX' });
      }
      // Normaliser le numéro
      const normalizedPhone = phone.replace(/\s/g, '').replace(/^(\+226|00226|226)/, '+226');
      
      // Vérifier si le téléphone existe déjà
      const existingPhoneUser = await User.findOne({ phone: normalizedPhone });
      if (existingPhoneUser) {
        return res.status(400).json({ message: 'Un utilisateur avec ce numéro de téléphone existe déjà' });
      }
      
      req.body.phone = normalizedPhone; // Utiliser le numéro normalisé
    } else {
      return res.status(400).json({ message: 'Type de connexion invalide. Utilisez "email" ou "phone"' });
    }

    // Créer l'utilisateur
    const userData = {
      name,
      password,
      role
    };

    if (loginType === 'email') {
      userData.email = email;
      userData.phone = phone || null; // Téléphone optionnel
    } else {
      userData.phone = req.body.phone;
      userData.email = email || null; // Email optionnel
    }

    const user = new User(userData);
    await user.save();

    // Générer le token
    const token = generateToken(user._id);

    res.status(201).json({
      message: 'Utilisateur créé avec succès',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified
      },
      token
    });
  } catch (error) {
    console.error('Erreur lors de l\'inscription:', error);
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      const message = field === 'email' 
        ? 'Un utilisateur avec cet email existe déjà' 
        : 'Un utilisateur avec ce numéro de téléphone existe déjà';
      return res.status(400).json({ message });
    }
    res.status(500).json({ message: error.message || 'Erreur serveur lors de l\'inscription' });
  }
};

const login = async (req, res) => {
  try {
    const { identifier, password, loginType = 'email' } = req.body;

    // Validation des données
    if (!identifier || !password) {
      const identifierLabel = loginType === 'phone' ? 'numéro de téléphone' : 'email';
      return res.status(400).json({ message: `${identifierLabel.charAt(0).toUpperCase() + identifierLabel.slice(1)} et mot de passe sont requis` });
    }

    let user;
    
    if (loginType === 'email') {
      // Validation email
      if (!identifier.includes('@')) {
        return res.status(400).json({ message: 'Veuillez entrer un email valide' });
      }
      user = await User.findOne({ email: identifier.toLowerCase() });
    } else if (loginType === 'phone') {
      // Normaliser le numéro de téléphone
      const normalizedPhone = identifier.replace(/\s/g, '').replace(/^(\+226|00226|226)/, '+226');
      if (!normalizedPhone.startsWith('+226')) {
        // Si pas de préfixe, ajouter +226
        const cleanPhone = normalizedPhone.replace(/^\+/, '');
        user = await User.findOne({ phone: `+226${cleanPhone}` });
      } else {
        user = await User.findOne({ phone: normalizedPhone });
      }
    } else {
      return res.status(400).json({ message: 'Type de connexion invalide. Utilisez "email" ou "phone"' });
    }

    if (!user) {
      const identifierLabel = loginType === 'phone' ? 'numéro de téléphone' : 'email';
      return res.status(401).json({ message: `${identifierLabel.charAt(0).toUpperCase() + identifierLabel.slice(1)} ou mot de passe incorrect` });
    }

    // Vérifier le mot de passe
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      const identifierLabel = loginType === 'phone' ? 'numéro de téléphone' : 'email';
      return res.status(401).json({ message: `${identifierLabel.charAt(0).toUpperCase() + identifierLabel.slice(1)} ou mot de passe incorrect` });
    }

    // Vérifier si 2FA est activé
    if (user.twoFactorAuth.enabled) {
      return res.json({
        message: 'Authentification 2FA requise',
        requiresTwoFactor: true,
        userId: user._id
      });
    }

    // Générer le token
    const token = generateToken(user._id);

    res.json({
      message: 'Connexion réussie',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        preferences: user.preferences,
        twoFactorEnabled: user.twoFactorAuth.enabled
      },
      token
    });
  } catch (error) {
    console.error('Erreur lors de la connexion:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la connexion' });
  }
};

const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        profileImage: user.profileImage,
        location: user.location,
        preferences: user.preferences,
        twoFactorEnabled: user.twoFactorAuth.enabled,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('Erreur lors de la récupération du profil:', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

const updateProfile = async (req, res) => {
  try {
    const { name, phone, preferences, location } = req.body;
    
    const updateData = {};
    if (name) updateData.name = name;
    if (phone) updateData.phone = phone;
    if (preferences) {
      // Récupérer l'utilisateur actuel pour merger les préférences
      const currentUser = await User.findById(req.user.id);
      updateData.preferences = { ...currentUser.preferences, ...preferences };
    }
    if (location) updateData.location = location;

    const user = await User.findByIdAndUpdate(
      req.user.id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    res.json({
      message: 'Profil mis à jour avec succès',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        profileImage: user.profileImage,
        location: user.location,
        preferences: user.preferences
      }
    });
  } catch (error) {
    console.error('Erreur lors de la mise à jour du profil:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la mise à jour' });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // Validation des données
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ 
        message: 'Mot de passe actuel et nouveau mot de passe requis' 
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ 
        message: 'Le nouveau mot de passe doit contenir au moins 6 caractères' 
      });
    }

    // Récupérer l'utilisateur avec le mot de passe
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    // Vérifier le mot de passe actuel
    const isCurrentPasswordValid = await user.comparePassword(currentPassword);
    if (!isCurrentPasswordValid) {
      return res.status(400).json({ 
        message: 'Mot de passe actuel incorrect' 
      });
    }

    // Vérifier que le nouveau mot de passe est différent
    const isSamePassword = await user.comparePassword(newPassword);
    if (isSamePassword) {
      return res.status(400).json({ 
        message: 'Le nouveau mot de passe doit être différent de l\'ancien' 
      });
    }

    // Mettre à jour le mot de passe
    user.password = newPassword;
    await user.save();

    console.log('Mot de passe modifié pour l\'utilisateur:', {
      userId: user._id,
      name: user.name
    });

    res.json({
      message: 'Mot de passe modifié avec succès'
    });

  } catch (error) {
    console.error('Erreur lors du changement de mot de passe:', error);
    res.status(500).json({ 
      message: 'Erreur serveur lors du changement de mot de passe' 
    });
  }
};

// Finaliser la connexion après vérification 2FA
const completeTwoFactorLogin = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ message: 'ID utilisateur requis' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    // Générer le token
    const token = generateToken(user._id);

    res.json({
      message: 'Connexion réussie',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        preferences: user.preferences,
        twoFactorEnabled: user.twoFactorAuth.enabled
      },
      token
    });

  } catch (error) {
    console.error('Erreur lors de la finalisation de connexion 2FA:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la connexion' });
  }
};

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword,
  completeTwoFactorLogin
};