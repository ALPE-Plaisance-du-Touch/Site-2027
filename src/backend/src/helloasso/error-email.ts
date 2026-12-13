import type { Email } from '../mail/mailer.js';

/**
 * Tells the administrators that a HelloAsso notification could not be processed. It quotes nothing
 * of it: the link leads to the archive, behind sign-in, where it can be replayed.
 */
export function helloAssoErrorEmail({ to, link }: { to: string[]; link: string }): Email {
  const fact = 'Une notification HelloAsso n’a pas pu être traitée : l’adhésion qu’elle porte n’est peut-être pas enregistrée.';
  const action = 'Consultez-la, puis rejouez-la une fois la cause réglée :';
  const signature = 'Message envoyé par le site de l’ALPE aux administrateurs.';
  return {
    to,
    subject: 'Notification HelloAsso en erreur',
    text: [fact, `${action}\n${link}`, signature].join('\n\n'),
    html: `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Notification HelloAsso en erreur</title></head>
<body style="margin:0;padding:24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#3a444c">
<p>${fact}</p>
<p>${action}<br><a href="${link}" style="color:#006b91">${link}</a></p>
<p style="color:#5c6670">${signature}</p>
</body>
</html>`,
  };
}
