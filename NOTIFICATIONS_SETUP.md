# Guide de Configuration des Notifications Push

## 🚨 Problème Actuel
Les notifications push ne fonctionnent plus dans **Expo Go** depuis SDK 53. Vous avez 3 options :

## 📋 Solution 1: Development Build (Recommandé)
Pour avoir des vraies notifications push pendant le développement :

### Étapes :
1. **Créer un compte Expo/EAS** (si pas déjà fait)
   ```bash
   npx eas-cli login
   ```

2. **Initialiser le projet EAS**
   ```bash
   cd mobile-app
   npx eas-cli init
   ```

3. **Configurer Firebase**
   - Créer un projet Firebase : https://console.firebase.google.com/
   - Ajouter une app Android/iOS
   - Télécharger `google-services.json` (Android) et `GoogleService-Info.plist` (iOS)
   - Placer ces fichiers dans le dossier `mobile-app/`

4. **Créer un development build**
   ```bash
   npx eas-cli build --profile development --platform android
   # ou
   npx eas-cli build --profile development --platform ios
   ```

5. **Installer le build sur votre appareil**
   - Android : Scanner le QR code ou télécharger l'APK
   - iOS : Installer via TestFlight ou lien direct

## 📋 Solution 2: Retour à SDK 52 (Temporaire)
Pour continuer à utiliser Expo Go :

1. **Downgrade vers SDK 52**
   ```bash
   cd mobile-app
   npx expo install --fix  # Pour vérifier les versions
   # Modifier package.json pour utiliser SDK 52
   ```

2. **Mettre à jour les dépendances**
   ```json
   {
     "expo": "~52.0.0",
     "expo-notifications": "~0.30.0"
   }
   ```

## 📋 Solution 3: Mode Simulation (Actuel)
✅ **Déjà implémenté** - L'app fonctionne en mode simulation avec notifications locales.

### Fonctionnalités disponibles :
- ✅ Notifications locales pour tester l'interface
- ✅ Gestion des permissions
- ✅ Navigation depuis les notifications
- ✅ Interface utilisateur complète

### Test des notifications :
1. Allez dans Profil → Tester les notifications
2. Une notification locale s'affichera immédiatement
3. Tapez sur la notification pour tester la navigation

## 🔧 Configuration Firebase Complète

### 1. Créer le projet Firebase :
1. Allez sur https://console.firebase.google.com/
2. Créez un nouveau projet nommé "signalement-incivisme"
3. Activez Cloud Messaging dans Build → Cloud Messaging

### 2. Configuration Backend :
Créez le fichier `backend/.env` :
```env
# Firebase Configuration
FIREBASE_PROJECT_ID=votre-project-id-firebase
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nVotre-clé-privée\n-----END PRIVATE KEY-----\n"
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@votre-project.iam.gserviceaccount.com

# MongoDB
MONGODB_URI=mongodb://localhost:27017/signalement-citoyen

# Server
PORT=3000
JWT_SECRET=votre-jwt-secret-securise
```

### 3. Obtenir les credentials Firebase :
1. Firebase Console → Project Settings → Service Accounts
2. Cliquez "Generate new private key"
3. Copiez les valeurs dans votre `.env`

## 🧪 Tests Disponibles

### Tests actuels (Mode simulation) :
- ✅ Test notification locale depuis le Profil
- ✅ Permissions de notifications
- ✅ Navigation depuis notifications
- ✅ Interface utilisateur

### Tests avec vraies notifications (après setup Firebase) :
- 📱 Notifications push réelles
- 🌍 Notifications de proximité
- 📊 Notifications de changement de statut
- 🏆 Notifications de points gagnés

## 🚀 Prochaines Étapes Recommandées

1. **Immédiat :** Tester l'app actuelle en mode simulation
2. **Court terme :** Configurer Firebase et créer un development build
3. **Moyen terme :** Tester sur appareils physiques avec vraies notifications
4. **Long terme :** Déploiement en production avec EAS Build

## 📱 Test sur Appareil Physique

### Avec development build :
```bash
# Créer un build de test
npx eas-cli build --profile development --platform android --local

# Installer sur votre appareil
adb install build.apk
```

### Vérifications :
- [ ] Permissions de notifications accordées
- [ ] Token FCM généré et enregistré
- [ ] Notifications reçues depuis le backend
- [ ] Navigation fonctionnelle depuis notifications

## 🆘 En cas de problème

### Logs utiles :
- Backend : `console.log` dans `firebaseService.js`
- Frontend : Messages dans React Native debugger
- Firebase : Console Firebase → Cloud Messaging → Logs

### Support :
- Documentation Expo : https://docs.expo.dev/push-notifications/
- Firebase Docs : https://firebase.google.com/docs/cloud-messaging/
- GitHub Issues : Signalez les problèmes spécifiques

---

**Note :** L'implémentation actuelle est complète et fonctionnelle. Le mode simulation permet de développer et tester toutes les fonctionnalités sans problème !