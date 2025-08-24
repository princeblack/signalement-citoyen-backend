# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Application mobile de signalement citoyen - A citizen reporting mobile application allowing citizens to report acts of incivility, disorder, corruption, or various infractions with evidence and geolocation for rapid intervention by competent authorities.

## Architecture

This is a full-stack React Native application with the following architecture:

### Frontend (Mobile)
- **Framework**: React Native (Expo or CLI)
- **Navigation**: React Navigation
- **HTTP Requests**: Axios or Fetch API
- **Maps**: React Native Maps (Google Maps / Mapbox)
- **State Management**: Redux Toolkit or Zustand
- **Push Notifications**: Firebase Cloud Messaging or OneSignal
- **Camera**: react-native-camera / expo-camera
- **Geolocation**: Geolocation API

### Backend (API Server)
- **Framework**: Node.js + Express.js
- **Authentication**: JWT + bcrypt
- **File Management**: Multer (local) or Cloud (Amazon S3, Google Cloud Storage)
- **External Services**: 
  - Push notifications: Firebase
  - Geocoding: Mapbox API / Google Maps API

### Database
- **Database**: MongoDB with Mongoose
- **Schemas**: users, reports, statuses, logs

## Key Features

### User Side
- Real-time photo/video capture with automatic geolocation
- Report categorization with text or voice description
- Report history with status tracking
- Push notifications
- Anonymous or identified reporting
- Offline mode
- Multi-language support (French, Mooré, Dioula, Fulfulde)

### Government/Admin Side
- Interactive map dashboard with reports
- Filtering by type, date, severity, zone
- Report assignment to competent services
- Status tracking and updates
- Statistics and reporting
- User management and moderation

### Intervention Agent Side
- Real-time report reception with push notifications
- Interactive map with GPS navigation
- Report details with evidence viewing
- Status updates and post-intervention evidence upload
- Offline mode with auto-sync

## Security Requirements

- Data encryption (photos, videos, geolocation)
- Optional anonymity for citizens
- Secure authentication for administrative accounts
- Compliance with national data protection laws
- Strong authentication for agents (OTP, professional card)
- Communication encryption and secure storage

## Development Environment Setup

Since this appears to be a new project without existing code structure, when starting development:

1. Initialize React Native project with Expo or React Native CLI
2. Set up Node.js/Express backend with MongoDB connection
3. Configure Firebase for push notifications
4. Set up mapping service (Google Maps or Mapbox)
5. Implement JWT authentication system

## Project Phases

1. Analysis and design: needs study + UI/UX mockups
2. Definition of incident categories
3. Prototype development (essential functions)
4. Pilot testing (restricted area)
5. Improvements (user feedback)
6. National deployment
7. Authority training
8. Communication campaign