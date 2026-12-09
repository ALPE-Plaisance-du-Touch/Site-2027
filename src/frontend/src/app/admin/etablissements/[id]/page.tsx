import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { Button, buttonClasses } from '@/components/ui/Button';
import { SCHOOL_TYPES, labelOf } from '@/lib/labels';
import { SchoolForm } from '../SchoolForm';
import { SchoolState } from '../SchoolState';
import { setSchoolActive, updateSchool } from '../actions';
import { attachmentChoices, formValuesOf, readSchool } from '../read-schools';

type Props = PageProps<'/admin/etablissements/[id]'>;

const SECONDARY = buttonClasses({ variant: 'outline', size: 'lg' });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await readSchool((await params).id)).shortName };
}

export default async function SchoolPage({ params }: Props) {
  const school = await readSchool((await params).id);
  const { id, fullName, active } = school;
  const values = formValuesOf(school);

  return (
    <>
      <PageHeader
        title={fullName}
        back={{ href: '/admin/etablissements', label: 'Établissements' }}
        summary={
          <>
            <SchoolState active={active} /> {labelOf(SCHOOL_TYPES, school.type)} à {school.town}.
          </>
        }
      />

      <Panel>
        <SchoolForm
          // A new form after each change, so that it starts from what is stored.
          key={Object.values(values).join('\u0000')}
          action={updateSchool.bind(null, id)}
          initial={values}
          attachments={await attachmentChoices(id)}
          submitLabel="Enregistrer"
        />
      </Panel>

      <Panel title="État">
        {active ? (
          <>
            <p className="m-0">
              Un établissement inactif n’est plus proposé, mais garde son historique. Vous pourrez
              le réactiver.
            </p>
            <form action={setSchoolActive.bind(null, id, false)}>
              <Button type="submit" variant="outline" size="lg">
                Rendre inactif
              </Button>
            </form>
          </>
        ) : (
          <>
            <p className="m-0">
              Cet établissement est inactif : il n’est plus proposé. Vous pouvez le réactiver, ou
              le supprimer s’il a été créé par erreur.
            </p>
            <div className="flex flex-wrap gap-3">
              <form action={setSchoolActive.bind(null, id, true)}>
                <Button type="submit" variant="outline" size="lg">
                  Réactiver
                </Button>
              </form>
              <Link
                href={`/admin/etablissements/${encodeURIComponent(id)}/supprimer`}
                className={SECONDARY}
              >
                Supprimer l’établissement
              </Link>
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
