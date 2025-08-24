const mongoose = require('mongoose');
const smsService = require('../services/smsService');
const VerificationCode = require('../models/VerificationCode');
require('dotenv').config();

const testSMSSystem = async () => {
  try {
    console.log('🧪 Test du système SMS SignaleApp\n');

    // Connexion à MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/signalement-citoyen');
    console.log('✅ Connexion MongoDB réussie\n');

    // Configuration
    const testPhone = '+22670123456'; // Numéro de test burkinabè
    console.log(`📱 Numéro de test: ${testPhone}`);
    console.log(`🌍 Environnement: ${process.env.NODE_ENV || 'development'}`);
    console.log(`📨 Mode SMS: ${process.env.SMS_MODE || 'development'}\n`);

    // Test 1: Validation du numéro
    console.log('🔍 Test 1: Validation du numéro de téléphone');
    const isValid = smsService.validateBurkinabePhone(testPhone);
    console.log(`Numéro valide: ${isValid ? '✅' : '❌'}\n`);

    // Test 2: Normalisation
    console.log('🔧 Test 2: Normalisation des numéros');
    const testNumbers = ['70123456', '226 70 12 34 56', '00226 70123456', '+226 70123456'];
    testNumbers.forEach(num => {
      const normalized = smsService.normalizePhoneNumber(num);
      console.log(`${num} → ${normalized}`);
    });
    console.log();

    // Test 3: Génération de code
    console.log('🎲 Test 3: Génération de codes de vérification');
    for (let i = 0; i < 5; i++) {
      const code = smsService.generateVerificationCode();
      console.log(`Code ${i + 1}: ${code} (longueur: ${code.length})`);
    }
    console.log();

    // Test 4: Création d'un code en base
    console.log('💾 Test 4: Création de code en base de données');
    const verificationCode = await VerificationCode.createCode({
      phone: testPhone,
      type: 'phone_verification',
      durationMinutes: 10
    });
    console.log(`✅ Code créé: ${verificationCode.code}`);
    console.log(`📅 Expire le: ${verificationCode.expiresAt.toLocaleString('fr-FR')}\n`);

    // Test 5: Envoi de SMS
    console.log('📤 Test 5: Envoi de SMS');
    try {
      const smsResult = await smsService.sendVerificationCode(
        testPhone, 
        verificationCode.code, 
        'verification'
      );
      console.log('✅ SMS envoyé avec succès:');
      console.log(`   Provider: ${smsResult.provider}`);
      console.log(`   Message ID: ${smsResult.messageId}`);
      if (smsResult.message) {
        console.log(`   Message: ${smsResult.message}`);
      }
    } catch (error) {
      console.log('❌ Erreur envoi SMS:', error.message);
    }
    console.log();

    // Test 6: Vérification du code
    console.log('🔍 Test 6: Vérification du code');
    const verification = await VerificationCode.verifyCode(
      testPhone, 
      verificationCode.code, 
      'phone_verification'
    );
    console.log(`Vérification: ${verification.success ? '✅' : '❌'}`);
    if (verification.success) {
      console.log(`Tentatives restantes: ${verification.remainingAttempts}`);
    } else {
      console.log(`Erreur: ${verification.error}`);
    }
    console.log();

    // Test 7: Statistiques
    console.log('📊 Test 7: Statistiques des codes');
    const stats = await VerificationCode.getStats();
    console.log('Statistiques par type:');
    stats.forEach(stat => {
      console.log(`   ${stat._id}: ${stat.total} total, ${stat.used} utilisés, ${stat.expired} expirés`);
    });
    console.log();

    // Test 8: Nettoyage
    console.log('🧹 Test 8: Nettoyage des codes expirés');
    const cleanupResult = await VerificationCode.cleanupExpiredCodes();
    console.log(`${cleanupResult.deletedCount} codes expirés supprimés\n`);

    // Configuration display
    console.log('⚙️  Configuration détectée:');
    console.log(`   Twilio configuré: ${!!process.env.TWILIO_ACCOUNT_SID ? '✅' : '❌'}`);
    console.log(`   Orange configuré: ${!!process.env.ORANGE_CLIENT_ID ? '✅' : '❌'}`);
    console.log(`   Mode développement: ${process.env.NODE_ENV === 'development' || process.env.SMS_MODE === 'development' ? '✅' : '❌'}\n`);

    console.log('🎉 Tests terminés avec succès !');

  } catch (error) {
    console.error('❌ Erreur lors des tests:', error);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Connexion fermée');
    process.exit(0);
  }
};

// Exécuter les tests
console.log('🚀 Démarrage des tests SMS...\n');
testSMSSystem();