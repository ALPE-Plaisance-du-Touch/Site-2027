import type { Email } from '../mail/mailer.js';
import { labelOfYear } from '../reference/school-years.js';

export interface DoubleMembershipEmailInput {
  to: string[];
  firstYear: number;
  count: number;
  /** The family's record in the administration. */
  link: string;
}

/**
 * Tells the administrators that a family holds several memberships for one year. It names nobody:
 * the link leads to the family, behind sign-in.
 */
export function doubleMembershipEmail({ to, firstYear, count, link }: DoubleMembershipEmailInput): Email {
  const year = labelOfYear(firstYear);
  const fact = `Une famille a ${count} adhésions pour l’année ${year}.`;
  const action = 'Vérifiez sa fiche, puis remboursez ou annulez l’adhésion en trop :';
  const signature = 'Message envoyé par le site de l’ALPE aux administrateurs.';
  return {
    to,
    subject: `Double adhésion ${year}`,
    text: [fact, `${action}\n${link}`, signature].join('\n\n'),
    html: `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Double adhésion ${year}</title></head>
<body style="margin:0;padding:24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#3a444c">
<p>${fact}</p>
<p>${action}<br><a href="${link}" style="color:#006b91">${link}</a></p>
<p style="color:#5c6670">${signature}</p>
</body>
</html>`,
  };
}
