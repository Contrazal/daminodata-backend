const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// Email de bienvenue
async function sendWelcomeEmail(user) {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #16a34a;">Bienvenue sur Daminodata !</h1>
      <p>Bonjour ${user.firstName} ${user.lastName},</p>
      <p>Votre compte a été créé avec succès. Vous bénéficiez de <strong>100 crédits</strong> offerts pour commencer.</p>
      <p>Voici ce que vous pouvez faire dès maintenant :</p>
      <ul>
        <li>🔍 Rechercher parmi 3.2M+ d'entreprises canadiennes</li>
        <li>📊 Exporter des listes d'entreprises</li>
        <li>🗺️ Visualiser les entreprises sur la carte</li>
      </ul>
      <a href="${process.env.FRONTEND_URL}/dashboard" style="background-color: #16a34a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; display: inline-block; margin-top: 16px;">Accéder à mon dashboard</a>
      <p style="margin-top: 32px; color: #666; font-size: 12px;">© 2025 Daminodata. Tous droits réservés.</p>
    </div>
  `;

  await transporter.sendMail({
    from: `"Daminodata" <${process.env.SMTP_USER}>`,
    to: user.email,
    subject: "Bienvenue sur Daminodata !",
    html,
  });
}

// Email d'export
async function sendExportEmail(user, filename) {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #16a34a;">Votre export est prêt !</h1>
      <p>Bonjour ${user.firstName} ${user.lastName},</p>
      <p>Votre fichier <strong>${filename}</strong> a été généré avec succès.</p>
      <p>Il contient les données que vous avez demandées.</p>
      <a href="${process.env.FRONTEND_URL}/exports/${filename}" style="background-color: #16a34a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; display: inline-block; margin-top: 16px;">Télécharger</a>
    </div>
  `;

  await transporter.sendMail({
    from: `"Daminodata" <${process.env.SMTP_USER}>`,
    to: user.email,
    subject: "Votre export est prêt",
    html,
  });
}

// Email d'abonnement
async function sendSubscriptionEmail(user, plan) {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #16a34a;">Merci pour votre abonnement !</h1>
      <p>Bonjour ${user.firstName} ${user.lastName},</p>
      <p>Vous êtes maintenant abonné au plan <strong>${plan}</strong>.</p>
      <p>Votre prochain renouvellement aura lieu dans 365 jours.</p>
      <p>Vous disposez désormais de <strong>${user.credits} crédits</strong>.</p>
    </div>
  `;

  await transporter.sendMail({
    from: `"Daminodata" <${process.env.SMTP_USER}>`,
    to: user.email,
    subject: "Confirmation de votre abonnement",
    html,
  });
}

module.exports = { sendWelcomeEmail, sendExportEmail, sendSubscriptionEmail };
