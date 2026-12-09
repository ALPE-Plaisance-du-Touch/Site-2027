/**
 * The round portrait of a person. Until photos come, the initial of the first name on deep blue.
 * Decorative: the name always stands next to it.
 */
export function Avatar({ name }: { name: string }) {
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase('fr') ?? '?';
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-control-lg w-control-lg shrink-0 items-center justify-center rounded-circle bg-inverse font-display text-xl leading-none font-bold text-on-brand select-none"
    >
      {initial}
    </span>
  );
}
