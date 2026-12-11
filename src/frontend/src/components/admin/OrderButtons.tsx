import { faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons';
import { IconButton } from '@/components/ui/IconButton';

interface OrderButtonsProps {
  /** Read out with each button, such as « Monter Statuts ». */
  name: string;
  /** Absent for the first of its list. */
  up?: () => Promise<void>;
  /** Absent for the last of its list. */
  down?: () => Promise<void>;
}

/** Up and down by one place, as plain forms. An empty place keeps the buttons aligned. */
export function OrderButtons({ name, up, down }: OrderButtonsProps) {
  const place = <span aria-hidden="true" className="w-control-lg shrink-0" />;
  return (
    <div className="flex gap-2">
      {up ? (
        <form action={up}>
          <IconButton type="submit" icon={faChevronUp} label={`Monter ${name}`} />
        </form>
      ) : (
        place
      )}
      {down ? (
        <form action={down}>
          <IconButton type="submit" icon={faChevronDown} label={`Descendre ${name}`} />
        </form>
      ) : (
        place
      )}
    </div>
  );
}
