import type { Metadata } from 'next';
import { cardClasses } from '@/components/site/Card';
import { PersonBubble } from '@/components/site/PersonBubble';
import { PageHero } from '@/components/site/PageHero';
import { FUNCTIONS, labelOf } from '@/lib/labels';
import { readPublic } from '@/lib/public-api';
import { publicMetadata } from '@/lib/seo';
import type { PublicFiles, PublicTeam, TeamMember } from '@/lib/public-types';

const LEAD = 'Des parents bénévoles, élus chaque année en assemblée générale pour faire vivre l’association.';

export const metadata: Metadata = publicMetadata({ title: 'L’équipe', description: LEAD, path: '/association/equipe' });

const TRAIL = [{ label: 'L’association', href: '/association' }];

/** A name and a face only with the consent of this mandate; the function and its address always. */
function BureauMember({ member, files }: { member: TeamMember; files: PublicFiles }) {
  const role = labelOf(FUNCTIONS, member.function);
  const [localPart, domain] = member.functionEmail?.split('@') ?? [];
  const photo = member.photoId ? files[member.photoId] : null;
  return (
    <li className={`${cardClasses()} flex items-center gap-4 p-5`}>
      <PersonBubble name={member.name} photo={photo} />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="m-0 text-xs font-bold tracking-wide text-accent uppercase">{role}</p>
        {member.name ? <p className="m-0 font-heading text-lg font-bold text-heading wrap-anywhere">{member.name}</p> : null}
        {member.functionEmail ? (
          <a href={`mailto:${member.functionEmail}`} className="text-sm wrap-anywhere">
            {/* Too long for its card, it is cut before the @ rather than anywhere. */}
            {localPart}
            <wbr />@{domain}
          </a>
        ) : null}
      </div>
    </li>
  );
}

export default async function TeamPage() {
  const { schoolYear, bureau, board, files } = await readPublic<PublicTeam>('/api/public/team');
  // A member of the board without consent would only repeat the function: left out.
  const shownBoard = board.filter(({ name }) => name);
  return (
    <>
      <PageHero title="L’équipe" trail={TRAIL} lead={LEAD}>
        <p className="m-0 font-heading text-sm font-bold tracking-caps text-accent uppercase">Année scolaire {schoolYear}</p>
      </PageHero>

      <section aria-labelledby="bureau" className="py-12">
        <div className="mx-auto flex max-w-page flex-col gap-6 px-gutter">
          <h2 id="bureau" className="text-2xl sm:text-3xl">
            Le bureau
          </h2>
          <p className="m-0 max-w-narrow text-md">
            Le bureau gère l’association au quotidien et la représente auprès de la mairie et des établissements.
          </p>
          {bureau.length > 0 ? (
            <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {bureau.map((member) => (
                <BureauMember key={member.id} member={member} files={files} />
              ))}
            </ul>
          ) : (
            <p className="m-0 text-md">Le bureau de l’année n’est pas encore élu.</p>
          )}
        </div>
      </section>

      {shownBoard.length > 0 ? (
        <section aria-labelledby="conseil" className="bg-page-muted py-12">
          <div className="mx-auto flex max-w-page flex-col gap-6 px-gutter">
            <h2 id="conseil" className="text-2xl sm:text-3xl">
              Le conseil d’administration
            </h2>
            <p className="m-0 max-w-narrow text-md">
              Le conseil d’administration fixe les orientations de l’année. Il réunit le bureau et les parents élus
              suivants.
            </p>
            <ul className="m-0 grid list-none gap-x-8 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {shownBoard.map((member) => (
                <li key={member.id} className="flex items-center gap-3 border-b border-line py-3">
                  <PersonBubble name={member.name} photo={member.photoId ? files[member.photoId] : null} size="md" />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-bold wrap-anywhere">{member.name}</span>
                    {member.school ? <span className="text-sm text-muted">{member.school.shortName}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </>
  );
}
