import { config } from '../config.js';

/** Sends over HTTPS (Brevo), because free hosting plans often block SMTP ports. */
export async function sendResetMail(to: string, link: string) {
  if (!config.brevoKey || !config.mailFrom) {
    // Without a mail provider the link is only printed on a developer's own machine.
    if (!config.isProd) console.log(`Password reset link: ${link}`);
    else console.warn('BREVO_API_KEY / MAIL_FROM missing: reset email not sent.');
    return;
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': config.brevoKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { email: config.mailFrom, name: 'MR Emballage' },
      to: [{ email: to }],
      subject: 'Réinitialisation de votre mot de passe',
      htmlContent: `<p>Pour choisir un nouveau mot de passe (lien valable 30 minutes) :</p><p><a href="${link}">${link}</a></p><p>Si vous n'avez rien demandé, ignorez ce message.</p>`,
    }),
  });
  if (!res.ok) throw new Error(`Brevo responded ${res.status}`);
}
