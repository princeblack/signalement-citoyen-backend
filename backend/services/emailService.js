const nodemailer = require('nodemailer');
const crypto = require('crypto');

class EmailService {
  constructor() {
    this.transporter = null;
    this.setupTransporter();
  }

  setupTransporter() {
    // Configuration pour différents fournisseurs d'email
    if (process.env.EMAIL_SERVICE === 'gmail') {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASSWORD
        }
      });
    } else if (process.env.EMAIL_SERVICE === 'sendgrid') {
      this.transporter = nodemailer.createTransport({
        host: 'smtp.sendgrid.net',
        port: 587,
        secure: false,
        auth: {
          user: 'apikey',
          pass: process.env.SENDGRID_API_KEY
        }
      });
    } else {
      // Configuration SMTP générique
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'localhost',
        port: process.env.SMTP_PORT || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASSWORD
        }
      });
    }
  }

  generateResetToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  async sendPasswordResetEmail(email, resetToken, userLanguage = 'fr') {
    try {
      const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}&email=${encodeURIComponent(email)}`;
      
      const templates = this.getEmailTemplates(userLanguage);
      const template = templates.passwordReset;
      
      const mailOptions = {
        from: process.env.EMAIL_FROM || 'noreply@signalement-citoyen.bf',
        to: email,
        subject: template.subject,
        html: template.html.replace('{{resetUrl}}', resetUrl).replace('{{email}}', email)
      };

      // En mode développement, afficher le contenu au lieu d'envoyer
      if (process.env.NODE_ENV === 'development') {
        console.log('=== EMAIL DE RESET PASSWORD (MODE DEV) ===');
        console.log('To:', email);
        console.log('Subject:', template.subject);
        console.log('Reset URL:', resetUrl);
        console.log('Reset Token:', resetToken);
        console.log('==========================================');
        
        return {
          success: true,
          messageId: 'dev-mode-' + Date.now(),
          resetUrl,
          resetToken // Retourner le token en mode dev pour les tests
        };
      }

      const result = await this.transporter.sendMail(mailOptions);
      
      console.log('Email de reset envoyé:', {
        messageId: result.messageId,
        email: email,
        resetToken: resetToken.substring(0, 8) + '...' // Log partiel pour sécurité
      });

      return {
        success: true,
        messageId: result.messageId
      };
    } catch (error) {
      console.error('Erreur envoi email reset:', error);
      throw new Error('Impossible d\'envoyer l\'email de réinitialisation');
    }
  }

  async sendVerificationEmail(email, verificationToken, userLanguage = 'fr') {
    try {
      const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}&email=${encodeURIComponent(email)}`;
      
      const templates = this.getEmailTemplates(userLanguage);
      const template = templates.emailVerification;
      
      const mailOptions = {
        from: process.env.EMAIL_FROM || 'noreply@signalement-citoyen.bf',
        to: email,
        subject: template.subject,
        html: template.html.replace('{{verificationUrl}}', verificationUrl).replace('{{email}}', email)
      };

      // En mode développement
      if (process.env.NODE_ENV === 'development') {
        console.log('=== EMAIL DE VERIFICATION (MODE DEV) ===');
        console.log('To:', email);
        console.log('Subject:', template.subject);
        console.log('Verification URL:', verificationUrl);
        console.log('========================================');
        
        return {
          success: true,
          messageId: 'dev-mode-' + Date.now(),
          verificationUrl
        };
      }

      const result = await this.transporter.sendMail(mailOptions);
      
      console.log('Email de vérification envoyé:', {
        messageId: result.messageId,
        email: email
      });

      return {
        success: true,
        messageId: result.messageId
      };
    } catch (error) {
      console.error('Erreur envoi email vérification:', error);
      throw new Error('Impossible d\'envoyer l\'email de vérification');
    }
  }

  getEmailTemplates(language = 'fr') {
    const templates = {
      fr: {
        passwordReset: {
          subject: 'Réinitialisation de votre mot de passe - Signalement Citoyen',
          html: `
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                .container { max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif; }
                .header { background: #2E7D32; color: white; padding: 20px; text-align: center; }
                .content { padding: 30px; background: #f9f9f9; }
                .button { background: #2E7D32; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block; margin: 20px 0; }
                .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>🏛️ Signalement Citoyen</h1>
                  <p>Réinitialisation de mot de passe</p>
                </div>
                <div class="content">
                  <h2>Bonjour,</h2>
                  <p>Vous avez demandé la réinitialisation de votre mot de passe pour votre compte <strong>{{email}}</strong>.</p>
                  <p>Cliquez sur le bouton ci-dessous pour créer un nouveau mot de passe :</p>
                  <a href="{{resetUrl}}" class="button">Réinitialiser mon mot de passe</a>
                  <p><strong>Ce lien expire dans 1 heure.</strong></p>
                  <p>Si vous n'avez pas demandé cette réinitialisation, vous pouvez ignorer cet email en toute sécurité.</p>
                </div>
                <div class="footer">
                  <p>Cet email a été envoyé automatiquement, merci de ne pas y répondre.</p>
                  <p>Signalement Citoyen - Burkina Faso</p>
                </div>
              </div>
            </body>
            </html>
          `
        },
        emailVerification: {
          subject: 'Vérifiez votre adresse email - Signalement Citoyen',
          html: `
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <style>
                .container { max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif; }
                .header { background: #2E7D32; color: white; padding: 20px; text-align: center; }
                .content { padding: 30px; background: #f9f9f9; }
                .button { background: #2E7D32; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block; margin: 20px 0; }
                .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>🏛️ Signalement Citoyen</h1>
                  <p>Vérification d'email</p>
                </div>
                <div class="content">
                  <h2>Bienvenue !</h2>
                  <p>Merci de vous être inscrit sur Signalement Citoyen avec l'email <strong>{{email}}</strong>.</p>
                  <p>Pour activer votre compte, veuillez vérifier votre adresse email :</p>
                  <a href="{{verificationUrl}}" class="button">Vérifier mon email</a>
                  <p><strong>Ce lien expire dans 24 heures.</strong></p>
                </div>
                <div class="footer">
                  <p>Cet email a été envoyé automatiquement, merci de ne pas y répondre.</p>
                  <p>Signalement Citoyen - Burkina Faso</p>
                </div>
              </div>
            </body>
            </html>
          `
        }
      }
    };

    return templates[language] || templates.fr;
  }

  async testConnection() {
    try {
      if (process.env.NODE_ENV === 'development') {
        console.log('Mode développement: connexion email simulée');
        return { success: true, message: 'Mode développement actif' };
      }

      await this.transporter.verify();
      console.log('Connexion email établie avec succès');
      return { success: true, message: 'Connexion email établie' };
    } catch (error) {
      console.error('Erreur connexion email:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = new EmailService();