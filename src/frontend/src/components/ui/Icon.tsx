import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';

/**
 * A Font Awesome Free icon, inlined in the page. Always decorative: the text beside it carries
 * the meaning. Size it with a height utility; it takes the colour of the text.
 */
export function Icon({ icon, className = 'h-4' }: { icon: IconDefinition; className?: string }) {
  const [width, height, , , path] = icon.icon;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      fill="currentColor"
      className={`w-auto shrink-0 ${className}`}
    >
      <path d={Array.isArray(path) ? path.join('') : path} />
    </svg>
  );
}
