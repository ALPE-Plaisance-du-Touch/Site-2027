import { faUser } from '@fortawesome/free-solid-svg-icons';
import { Icon } from '@/components/ui/Icon';
import type { PublicFile } from '@/lib/public-types';
import { LibraryImage } from './LibraryImage';

const SIZES = {
  md: { box: 'h-12 w-12 text-xl', icon: 'h-5', pixels: '48px' },
  lg: { box: 'h-16 w-16 text-3xl', icon: 'h-6', pixels: '64px' },
} as const;

interface PersonBubbleProps {
  /** Null without the mandate's consent: neither name nor face. */
  name: string | null;
  photo?: PublicFile | null;
  size?: keyof typeof SIZES;
}

/**
 * The round portrait of a person: the photo of the mandate, or the initial of the first name on
 * deep blue. Decorative: the name or the function always stands beside it.
 */
export function PersonBubble({ name, photo, size = 'lg' }: PersonBubbleProps) {
  const { box, icon, pixels } = SIZES[size];
  const initial = name ? Array.from(name.trim())[0]?.toLocaleUpperCase('fr') : undefined;
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-circle bg-inverse font-display leading-none font-bold text-on-brand select-none ${box}`}
    >
      {name && photo ? (
        <LibraryImage file={photo} sizes={pixels} decorative className="h-full object-cover" />
      ) : initial ? (
        initial
      ) : (
        <Icon icon={faUser} className={icon} />
      )}
    </span>
  );
}
