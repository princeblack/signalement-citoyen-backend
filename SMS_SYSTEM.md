# 📱 Système SMS - SignaleApp Burkina Faso

## ✅ Fonctionnalités Implémentées

Le système SMS complet est maintenant opérationnel pour l'application SignaleApp, spécialement adapté au contexte burkinabè.

### 🎯 Fonctionnalités principales

1. **✅ Inscription/Connexion par téléphone**
   - Support complet des numéros burkinabè (+226XXXXXXXX)
   - Validation et normalisation automatique des numéros
   - Interface utilisateur avec choix Email/Téléphone

2. **✅ Vérification par SMS**
   - Codes de vérification à 6 chiffres
   - Expiration automatique (10 minutes)
   - Limitation des tentatives (3 max)
   - Interface intuitive avec saisie automatique

3. **✅ Réinitialisation de mot de passe**
   - Envoi de codes sécurisés par SMS
   - Interface guidée étape par étape
   - Validation robuste des nouveaux mots de passe

4. **✅ Services SMS multiples**
   - **Orange Burkina** (service local recommandé)
   - **Twilio** (service international de fallback)
   - **Mode développement** (simulation pour tests)

## 🏗️ Architecture

### Backend
```
/backend
├── services/
│   └── smsService.js          # Service SMS principal
├── models/
│   └── VerificationCode.js    # Modèle codes vérification
├── controllers/
│   └── smsController.js       # Contrôleur endpoints SMS
├── routes/
│   └── sms.js                 # Routes API SMS
└── scripts/
    └── testSMS.js             # Script de test complet
```

### Mobile App
```
/mobile-app/src
├── screens/auth/
│   ├── PhoneVerificationScreen.js  # Saisie codes SMS
│   ├── ForgotPasswordScreen.js     # Demande reset password
│   └── ResetPasswordScreen.js      # Nouveau mot de passe
└── services/
    └── api.js                      # API SMS calls
```

## 🚀 Utilisation

### 1. Configuration Backend

**Variables d'environnement (.env) :**
```bash
# Mode SMS
SMS_MODE=development    # ou 'production'

# Twilio (international)
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=+1234567890

# Orange Burkina (local)
ORANGE_SMS_API_URL=https://api.orange.com/smsmessaging/v1
ORANGE_CLIENT_ID=your_client_id
ORANGE_CLIENT_SECRET=your_client_secret
```

### 2. Endpoints API

```bash
# Vérification téléphone
POST /api/sms/send-verification
POST /api/sms/verify-phone

# Reset password
POST /api/sms/send-password-reset
POST /api/sms/reset-password

# Utilitaires
POST /api/sms/resend-code
GET /api/sms/stats (admin only)
```

### 3. Test du système

```bash
cd backend
node scripts/testSMS.js
```

## 📱 Flux Utilisateur

### Inscription par téléphone
1. **Choix méthode** : Utilisateur sélectionne "Téléphone"
2. **Saisie infos** : Nom + numéro + mot de passe
3. **Envoi SMS** : Code de vérification automatique
4. **Vérification** : Saisie du code à 6 chiffres
5. **Compte activé** : Utilisateur connecté

### Réinitialisation mot de passe
1. **"Mot de passe oublié"** depuis l'écran de connexion
2. **Saisie numéro** : Numéro de téléphone
3. **Réception SMS** : Code de réinitialisation
4. **Nouveau mot de passe** : Saisie sécurisée
5. **Connexion automatique** : Utilisateur connecté

## 🌍 Adaptation Burkina Faso

### Formats supportés
- `70123456` → `+22670123456`
- `+226 70 12 34 56` → `+22670123456`
- `00226 70123456` → `+22670123456`
- `226 70123456` → `+22670123456`

### Validation robuste
- Regex spécifique Burkina : `/^(\+226|00226|226)?[0-9]{8}$/`
- Normalisation automatique vers format international
- Support des espaces dans la saisie utilisateur

### Services locaux
- **Orange Burkina** en priorité (coûts locaux)
- **Twilio** en fallback (international)
- **Mode dev** pour tests gratuits

## 🔒 Sécurité

### Rate Limiting
- **5 SMS max** par 15 minutes par IP
- **3 renvois max** par 2 minutes par IP
- **10 vérifications max** par 15 minutes par IP

### Codes sécurisés
- **6 chiffres** aléatoires
- **Expiration 10 minutes**
- **3 tentatives maximum**
- **Invalidation automatique** après usage

### Protection données
- **Hachage mots de passe** avec bcrypt
- **Tokens JWT** sécurisés
- **Validation stricte** côté serveur

## 📊 Monitoring

### Statistiques disponibles
```javascript
GET /api/sms/stats
{
  "stats": [
    {
      "_id": "phone_verification",
      "total": 245,
      "used": 198,
      "expired": 23
    }
  ],
  "recentCodes": 34
}
```

### Logs détaillés
- Envois SMS avec provider utilisé
- Tentatives de vérification
- Erreurs avec contexte
- Nettoyage automatique des codes expirés

## 🧪 Tests

### Mode développement
```javascript
// Les SMS sont simulés dans la console
{
  "message": "Code de vérification envoyé",
  "code": "123456",  // Visible en mode dev
  "devMode": true
}
```

### Tests automatisés
```bash
# Test complet du système
node scripts/testSMS.js

# Résultats attendus :
✅ Validation numéros
✅ Normalisation formats
✅ Génération codes
✅ Envoi SMS (simulé)
✅ Vérification codes
✅ Statistiques
✅ Nettoyage
```

## 💰 Coûts et Fournisseurs

### Orange Burkina Faso (Recommandé)
- **Avantages** : Service local, tarifs préférentiels
- **Contact** : Orange Business Burkina Faso
- **Setup** : Contact commercial pour API access

### Twilio (International)
- **Avantages** : Setup immédiat, fiable
- **Coûts** : ~$0.075 par SMS au Burkina Faso
- **Setup** : Inscription sur https://www.twilio.com/

### Mode Développement
- **Coût** : Gratuit
- **Usage** : Tests et développement uniquement

## 🔧 Maintenance

### Nettoyage automatique
- Les codes expirés sont automatiquement supprimés par MongoDB
- Script de nettoyage manuel disponible : `VerificationCode.cleanupExpiredCodes()`

### Monitoring recommandé
- Surveiller les taux d'échec SMS
- Monitorer les statistiques d'usage
- Alertes sur les pics d'utilisation

## ✅ Statut Actuel

**🎉 Système complet et opérationnel !**

- ✅ Backend SMS fonctionnel
- ✅ Écrans mobile implémentés  
- ✅ Tests automatisés
- ✅ Documentation complète
- ✅ Adaptation Burkina Faso
- ✅ Sécurité robuste
- ✅ Mode développement pour tests

**Prêt pour la production avec Orange Burkina ou Twilio !** 🚀