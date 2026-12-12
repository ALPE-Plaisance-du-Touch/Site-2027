/**
 * The yellow stroke of the logo, the brand's only ornement: once per page, never carrying
 * information. Size it with width and height utilities.
 */
export function Swoosh({ className = 'h-4 w-32' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 620 90"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={`block shrink-0 text-swoosh ${className}`}
    >
      <path d="M4 78 C 150 22 420 6 616 12" fill="none" stroke="currentColor" strokeWidth="18" strokeLinecap="round" />
    </svg>
  );
}
