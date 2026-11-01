/**
 * The drifting dot field behind a dark band. Pure decoration: hidden from screen readers and
 * drawn in CSS, so it never delays the words and never animates anything but its own transform.
 */
export function Dots() {
  return (
    <div className="land-dots" aria-hidden="true">
      <div className="land-dots__layer land-dots__layer--far" />
      <div className="land-dots__layer land-dots__layer--near" />
    </div>
  );
}
