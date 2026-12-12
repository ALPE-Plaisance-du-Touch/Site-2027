import { Swoosh } from './Swoosh';

interface SectionTitleProps {
  title: string;
  /** A short word above, in capitals. */
  eyebrow?: string;
  lead?: string;
  level?: 2 | 3;
  /** On a dark band. */
  inverse?: boolean;
  /** The page's only swoosh, for a page without a hero. */
  swoosh?: boolean;
  id?: string;
}

/** The heading of a section: eyebrow, title and lead. */
export function SectionTitle({ title, eyebrow, lead, level = 2, inverse = false, swoosh = false, id }: SectionTitleProps) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className="flex max-w-narrow flex-col items-start gap-3">
      {eyebrow ? (
        <span className={`font-heading text-xs font-bold tracking-caps uppercase ${inverse ? 'text-on-brand' : 'text-accent'}`}>
          {eyebrow}
        </span>
      ) : null}
      <div className="flex flex-col gap-2">
        <Heading id={id} className={`${level === 2 ? 'text-2xl sm:text-3xl' : 'text-xl'} ${inverse ? 'text-on-brand' : ''}`}>
          {title}
        </Heading>
        {swoosh ? <Swoosh /> : null}
      </div>
      {lead ? <p className={`m-0 text-lg leading-normal ${inverse ? 'text-on-brand' : ''}`}>{lead}</p> : null}
    </div>
  );
}
