import { copy } from '../../session/copy';

export interface SealButtonProps {
  sealed: boolean;
  onSeal: () => void;
}

/**
 * One press, one seal. Keyboard activation arrives as a click (native button), and a
 * sealed row cannot be sealed again — so there is no pointer handler to double-count.
 */
export function SealButton({ sealed, onSeal }: SealButtonProps) {
  return (
    <button
      type="button"
      className="seal-button"
      data-sealed={sealed ? 'yes' : 'no'}
      aria-pressed={sealed}
      disabled={sealed}
      onClick={() => {
        if (!sealed) onSeal();
      }}
    >
      {copy('action.seal')}
    </button>
  );
}
