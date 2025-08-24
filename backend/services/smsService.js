const twilio = require('twilio');

class SMSService {
  constructor() {
    // Configuration pour Twilio (service international)
    this.twilioClient = null;
    if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
      this.twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    }
    
    // Configuration pour Orange Burkina API (service local)
    this.orangeConfig = {
      baseUrl: process.env.ORANGE_SMS_API_URL,
      clientId: process.env.ORANGE_CLIENT_ID,
      clientSecret: process.env.ORANGE_CLIENT_SECRET,
      accessToken: null,
      tokenExpiry: null
    };
  }

  /**
   * Générer un code de vérification à 6 chiffres
   */
  generateVerificationCode() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Valider le format du numéro de téléphone burkinabè
   */
  validateBurkinabePhone(phone) {
    const phoneRegex = /^\+226[0-9]{8}$/;
    return phoneRegex.test(phone);
  }

  /**
   * Normaliser le numéro de téléphone au format international
   */
  normalizePhoneNumber(phone) {
    // Nettoyer le numéro
    let cleanPhone = phone.replace(/\s/g, '');
    
    // Ajouter le préfixe burkinabè si nécessaire
    if (cleanPhone.startsWith('00226')) {
      cleanPhone = '+' + cleanPhone.substring(2);
    } else if (cleanPhone.startsWith('226')) {
      cleanPhone = '+' + cleanPhone;
    } else if (!cleanPhone.startsWith('+226') && cleanPhone.length === 8) {
      cleanPhone = '+226' + cleanPhone;
    }
    
    return cleanPhone;
  }

  /**
   * Obtenir un token d'accès Orange API
   */
  async getOrangeAccessToken() {
    try {
      if (this.orangeConfig.accessToken && 
          this.orangeConfig.tokenExpiry && 
          Date.now() < this.orangeConfig.tokenExpiry) {
        return this.orangeConfig.accessToken;
      }

      const response = await fetch(`${this.orangeConfig.baseUrl}/oauth/v3/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': `Basic ${Buffer.from(
            `${this.orangeConfig.clientId}:${this.orangeConfig.clientSecret}`
          ).toString('base64')}`
        },
        body: 'grant_type=client_credentials'
      });

      const data = await response.json();
      
      if (response.ok) {
        this.orangeConfig.accessToken = data.access_token;
        this.orangeConfig.tokenExpiry = Date.now() + (data.expires_in * 1000);
        return data.access_token;
      }
      
      throw new Error(`Orange API auth failed: ${data.error_description}`);
    } catch (error) {
      console.error('Erreur authentification Orange API:', error);
      throw error;
    }
  }

  /**
   * Envoyer SMS via Orange Burkina API (service local)
   */
  async sendSMSViaOrange(to, message) {
    try {
      const accessToken = await this.getOrangeAccessToken();
      const normalizedPhone = this.normalizePhoneNumber(to);

      if (!this.validateBurkinabePhone(normalizedPhone)) {
        throw new Error('Numéro de téléphone burkinabè invalide');
      }

      const response = await fetch(`${this.orangeConfig.baseUrl}/smsmessaging/v1/outbound/tel:+226XXXXXXXX/requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          outboundSMSMessageRequest: {
            address: `tel:${normalizedPhone}`,
            senderAddress: 'tel:+226XXXXXXXX', // Numéro émetteur
            outboundSMSTextMessage: {
              message: message
            }
          }
        })
      });

      const data = await response.json();
      
      if (response.ok) {
        console.log('SMS envoyé via Orange API:', normalizedPhone);
        return { success: true, provider: 'orange', messageId: data.outboundSMSMessageRequest?.deliveryInfoList?.deliveryInfo?.[0]?.deliveryStatus };
      }
      
      throw new Error(`Orange SMS failed: ${data.requestError?.serviceException?.text}`);
    } catch (error) {
      console.error('Erreur envoi SMS Orange:', error);
      throw error;
    }
  }

  /**
   * Envoyer SMS via Twilio (service international de fallback)
   */
  async sendSMSViaTwilio(to, message) {
    try {
      if (!this.twilioClient) {
        throw new Error('Twilio non configuré');
      }

      const normalizedPhone = this.normalizePhoneNumber(to);

      if (!this.validateBurkinabePhone(normalizedPhone)) {
        throw new Error('Numéro de téléphone burkinabè invalide');
      }

      const result = await this.twilioClient.messages.create({
        body: message,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: normalizedPhone
      });

      console.log('SMS envoyé via Twilio:', normalizedPhone, result.sid);
      return { success: true, provider: 'twilio', messageId: result.sid };
    } catch (error) {
      console.error('Erreur envoi SMS Twilio:', error);
      throw error;
    }
  }

  /**
   * Envoyer SMS avec fallback automatique
   */
  async sendSMS(to, message, options = {}) {
    const { preferredProvider = 'orange', maxRetries = 2 } = options;
    let lastError;

    // Essayer d'abord le fournisseur préféré
    try {
      if (preferredProvider === 'orange' && this.orangeConfig.baseUrl) {
        return await this.sendSMSViaOrange(to, message);
      } else if (preferredProvider === 'twilio' && this.twilioClient) {
        return await this.sendSMSViaTwilio(to, message);
      }
    } catch (error) {
      console.log(`Échec ${preferredProvider}, tentative de fallback...`);
      lastError = error;
    }

    // Fallback vers l'autre fournisseur
    try {
      if (preferredProvider === 'orange' && this.twilioClient) {
        return await this.sendSMSViaTwilio(to, message);
      } else if (preferredProvider === 'twilio' && this.orangeConfig.baseUrl) {
        return await this.sendSMSViaOrange(to, message);
      }
    } catch (error) {
      console.error('Tous les fournisseurs SMS ont échoué:', error);
      lastError = error;
    }

    throw new Error(`Impossible d'envoyer le SMS: ${lastError.message}`);
  }

  /**
   * Envoyer code de vérification
   */
  async sendVerificationCode(phone, code, type = 'verification') {
    let message;
    
    switch (type) {
      case 'verification':
        message = `SignaleApp: Votre code de vérification est ${code}. Ce code expire dans 10 minutes. Ne le partagez avec personne.`;
        break;
      case 'password_reset':
        message = `SignaleApp: Votre code de réinitialisation est ${code}. Ce code expire dans 10 minutes. Ne le partagez avec personne.`;
        break;
      case 'login_verification':
        message = `SignaleApp: Code de connexion ${code}. Expire dans 5 minutes.`;
        break;
      default:
        message = `SignaleApp: Votre code est ${code}`;
    }

    try {
      const result = await this.sendSMS(phone, message);
      console.log(`Code ${type} envoyé à ${phone}: ${code}`);
      return result;
    } catch (error) {
      console.error(`Erreur envoi code ${type}:`, error);
      throw error;
    }
  }

  /**
   * Mode développement - simuler l'envoi de SMS
   */
  async sendSMSDevelopment(to, message) {
    const normalizedPhone = this.normalizePhoneNumber(to);
    console.log('📱 [MODE DEV] SMS simulé:');
    console.log(`📞 Destinataire: ${normalizedPhone}`);
    console.log(`💬 Message: ${message}`);
    console.log(`🕐 Envoyé à: ${new Date().toLocaleString('fr-FR')}`);
    
    return { 
      success: true, 
      provider: 'development', 
      messageId: 'dev_' + Date.now(),
      phone: normalizedPhone,
      message 
    };
  }

  /**
   * Méthode principale d'envoi selon l'environnement
   */
  async send(to, message, options = {}) {
    if (process.env.NODE_ENV === 'development' || process.env.SMS_MODE === 'development') {
      return await this.sendSMSDevelopment(to, message);
    }
    
    return await this.sendSMS(to, message, options);
  }
}

module.exports = new SMSService();