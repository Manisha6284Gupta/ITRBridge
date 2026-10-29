import { motion } from 'framer-motion';
import { copy } from '../../session/copy';
import { sealPress, sealRing } from '../../motion/variants';

export interface SealButtonProps {
  sealed: boolean;
  onSeal: () => void;
  /** Read once by the screen; a reduced visitor gets the plain button and no ring. */
  reduced?: boolean;
}

/**
 * One press, one seal. Keyboard activation arrives as a click (native button), and a
 * sealed row cannot be sealed again — so there is no pointer handler to double-count.
 */
export function SealButton({ sealed, onSeal, reduced = false }: SealButtonProps) {
  const face = (
    <>
      {reduced ? null : (
        <motion.span className="seal-button__ring" data-seal-ring aria-hidden="true" variants={sealRing} />
      )}
      {copy('action.seal')}
    </>
  );

  if (reduced) {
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
        {face}
      </button>
    );
  }

  return (
    <motion.button
      type="button"
      className="seal-button"
      data-sealed={sealed ? 'yes' : 'no'}
      aria-pressed={sealed}
      disabled={sealed}
      variants={sealPress}
      initial="idle"
      whileTap="pressed"
      onClick={() => {
        if (!sealed) onSeal();
      }}
    >
      {face}
    </motion.button>
  );
}
