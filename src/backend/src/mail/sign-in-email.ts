import type { Email } from './mailer.js';

/** `link` is built by us from the public site address and a random token: it needs no escaping. */
export function signInEmail(to: string, link: string, validMinutes: number): Email {
  const intro =
    'Vous avez demandé à vous connecter au site de l’ALPE. Ouvrez ce lien, puis confirmez la connexion :';
  const validity = `Ce lien est valable ${validMinutes} minutes et ne sert qu’une fois.`;
  const ignore = 'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.';
  const signature = 'ALPE — Association Locale de Parents d’Élèves, Plaisance du Touch';

  return {
    to,
    subject: 'Votre lien de connexion à l’ALPE',
    text: ['Bonjour,', intro, link, validity, ignore, signature].join('\n\n'),
    html: `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Votre lien de connexion</title></head>
<body style="margin:0;padding:24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#3a444c">
<p>Bonjour,</p>
<p>${intro}</p>
<p><a href="${link}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:#006b91;color:#ffffff;font-weight:bold;text-decoration:none">Me connecter</a></p>
<p>Si le bouton ne fonctionne pas, copiez cette adresse dans votre navigateur :<br>${link}</p>
<p>${validity}</p>
<p>${ignore}</p>
<p>${signature}</p>
</body>
</html>`,
  };
}
