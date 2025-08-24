# Projet d’application mobile de signalement citoyen

## 1. Architecture globale

### 1.1 Frontend (Mobile)

* **Framework** : React Native (Expo ou CLI)
* **Librairies principales** :

  * Navigation : React Navigation
  * Requêtes HTTP : Axios ou Fetch API
  * Cartographie : React Native Maps (Google Maps / Mapbox)
  * Gestion d’état : Redux Toolkit ou Zustand
  * Notifications push : Firebase Cloud Messaging ou OneSignal
  * Prise de photo/vidéo : react-native-camera / expo-camera
  * Géolocalisation : Geolocation API

### 1.2 Backend (Serveur API)

* **Technologies** : Node.js + Express.js
* **Authentification** : JWT + bcrypt
* **Services tiers** :

  * Push : Firebase
  * Géocodage : Mapbox API / Google Maps API
* **Gestion de fichiers** : Multer (local) ou Cloud (Amazon S3, Google Cloud Storage)

### 1.3 Base de données

* MongoDB avec Mongoose

  * Schémas : utilisateurs, signalements, statuts, logs

---

## 2. Objectif principal

Créer une application mobile permettant aux citoyens de signaler rapidement et facilement des actes d’incivisme, désordre, corruption ou infractions diverses, avec preuves et géolocalisation, pour permettre une intervention rapide des autorités compétentes.

---

## 3. Parties prenantes

* **Utilisateurs publics** : citoyens signalant les incidents
* **Gouvernement** : ministères concernés
* **Autorités locales / intervenants** : police municipale, gendarmerie, services d’hygiène
* **Administrateurs techniques** : gestion des serveurs, plateforme, modération

---

## 4. Fonctionnalités côté utilisateur

### 4.1 Signalement rapide

* Photo / vidéo en temps réel
* Géolocalisation automatique
* Choix de catégorie d’incivisme
* Description texte ou vocale
* Historique des signalements avec statut
* Notifications push
* Signalement anonyme ou identifié
* Mode hors connexion
* Traduction multilingue : français, mooré, dioula, fulfuldé
* Guide d’utilisation / droits et devoirs

---

## 5. Fonctionnalités côté gouvernement / administration

### 5.1 Tableau de bord

* Carte interactive avec signalements
* Filtres par type, date, gravité, zone
* Affectation des signalements à services compétents
* Suivi et mise à jour des statuts
* Statistiques et rapports
* Gestion des utilisateurs et modération
* Envoi d’alertes massives

---

## 6. Sécurité et confidentialité

* Chiffrement des données (photos, vidéos, géolocalisation)
* Anonymat optionnel pour les citoyens
* Authentification sécurisée pour comptes administratifs
* Conformité aux lois nationales de protection des données

---

## 7. Phases du projet

1. Analyse et conception : étude besoins + maquettes UI/UX
2. Définition des catégories d’incidents
3. Développement du prototype (fonctions essentielles)
4. Tests pilotes (zone restreinte)
5. Améliorations (retours utilisateurs)
6. Déploiement national
7. Formation des autorités
8. Campagne de communication

---

## 8. Idées d’extensions futures

* Gamification civique
* IA pour reconnaissance automatique d’incidents
* Intégration avec caméras urbaines
* Version web
* Évaluation des services publics par les citoyens

---

## 9. Interface et fonctionnalités côté intervenants

### 9.1 Objectifs

* Recevoir immédiatement les signalements
* Visualiser emplacement sur carte GPS
* Accéder à toutes les informations et preuves
* Mettre à jour statut et ajouter compte rendu/preuves

### 9.2 Fonctionnalités clés

#### 9.2.1 Réception des signalements

* Liste en temps réel filtrable
* Notification push instantanée
* Filtrage par urgence, type d’incident, zone

#### 9.2.2 Vue carte interactive

* Géolocalisation agent et lieu signalé
* Navigation intégrée
* Itinéraire optimisé

#### 9.2.3 Détail du signalement

* Photos/vidéos + description
* Heure et date
* Coordonnées (si non anonyme)
* Historique des mises à jour

#### 9.2.4 Actions possibles

* Accepter / prendre en charge le signalement
* Changer le statut
* Ajouter preuves post-intervention
* Envoyer commentaire au citoyen (optionnel)

#### 9.2.5 Mode hors ligne

* Accès aux signalements reçus
* Synchronisation automatique dès retour en ligne

### 9.3 Interface proposée

* Application mobile Android prioritaire
* Trois onglets :

  1. Signalements
  2. Carte
  3. Profil / paramètres

### 9.4 Sécurité spécifique

* Authentification forte (OTP, carte pro)
* Journalisation / traçabilité
* Chiffrement des communications et stockage sécurisé

### 9.5 Flux de traitement

1. Signalement reçu
2. Affectation à un service ou agent
3. Réception immédiate par l’agent
4. Navigation vers lieu
5. Intervention et mise à jour + preuves
6. Clôture et synchronisation back-office

