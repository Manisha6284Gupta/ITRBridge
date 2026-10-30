/**
 * The three facts under the hero buttons. Each carries a drawing rather than a dot, and which
 * drawing is data: `data/ui/landing.en.json` names a shape per fact, so the set can be changed
 * without touching a component. The drawings are filled in the theme's ink by `currentColor`,
 * and they shrink with the text, so they never read louder than the line they belong to.
 */

const SHAPES = {
  /** A laptop: a screen over a base. The fact is "nothing leaves this device". */
  laptop: (
    <>
      <rect x="3.2" y="5" width="13.6" height="9" rx="1.4" />
      <path d="M2 16.6h16" />
    </>
  ),
  /** A laptop with a keyhole: no login, no account. */
  key: (
    <>
      <rect x="3.2" y="3.6" width="13.6" height="8.6" rx="1.4" />
      <path d="M2 15.4h16" />
      <circle cx="10" cy="7.4" r="1.7" />
      <path d="M10 8.9v2" />
    </>
  ),
  /** A tick on a page: the work is saved as it is typed. */
  check: (
    <>
      <path d="M5.4 2.8h7.4l2.8 2.8v11.6H5.4z" />
      <path d="M12.4 3.1v3h3" />
      <path d="M8 12l1.7 1.7 3-3.2" />
    </>
  ),
} as const;

export type FactShape = keyof typeof SHAPES;

export interface FactIconProps {
  shape: FactShape;
}

export function FactIcon({ shape }: FactIconProps) {
  const drawing = SHAPES[shape];
  if (!drawing) throw new Error(`unknown hero fact shape: ${shape}`);

  return (
    <svg
      className="land-fact__icon"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {drawing}
    </svg>
  );
}
