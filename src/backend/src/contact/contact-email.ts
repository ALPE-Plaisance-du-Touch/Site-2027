import type { Email } from '../mail/mailer.js';

const SIGNATURE = 'Message envoyé depuis le formulaire de contact du site de l’ALPE.';

/** What a visitor wrote: it may contain anything, so the HTML version escapes it. */
function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export interface ContactEmailInput {
  to: string[];
  cc: string[];
  name: string;
  email: string;
  subject: string;
  message: string;
  /** The message in the inbox of the administration. */
  link: string;
}

export function contactEmail({ to, cc, name, email, subject, message, link }: ContactEmailInput): Email {
  const reply = `Répondez à ce message pour écrire à ${name}.`;
  const inbox = 'Marquez-le comme traité dans l’administration une fois la réponse faite :';
  const paragraphs = message.split(/\r?\n\s*\r?\n/).map((paragraph) =>
    escapeHtml(paragraph).replaceAll(/\r?\n/g, '<br>'),
  );

  return {
    to,
    ...(cc.length > 0 && { cc }),
    replyTo: { name, address: email },
    subject: `Message du site : ${subject}`,
    text: [
      `De : ${name} <${email}>`,
      `Sujet : ${subject}`,
      message,
      reply,
      `${inbox}\n${link}`,
      SIGNATURE,
    ].join('\n\n'),
    html: `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Message du site</title></head>
<body style="margin:0;padding:24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#3a444c">
<p><strong>De :</strong> ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;<br>
<strong>Sujet :</strong> ${escapeHtml(subject)}</p>
${paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join('\n')}
<p>${escapeHtml(reply)}</p>
<p>${inbox}<br><a href="${link}" style="color:#006b91">${link}</a></p>
<p style="color:#5c6670">${SIGNATURE}</p>
</body>
</html>`,
  };
}
