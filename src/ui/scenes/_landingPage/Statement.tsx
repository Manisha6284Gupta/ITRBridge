import { useMotionValueEvent, useScroll } from 'framer-motion';
import { Fragment, useRef, useState } from 'react';
import { copy } from '../../session/copy';

export interface StatementProps {
  /** False renders the sentence solid: reduced motion, or the config switch. */
  animated: boolean;
}

/**
 * The old landing page's own sentence, holding still while it fills in letter by letter as the
 * reader scrolls past it. That is the reference site's effect: no movement and no new colours, a
 * letter simply goes from faded to solid once the reader has scrolled far enough to reach it.
 *
 * Every letter is in the markup from the start, so the sentence reads correctly with no script and
 * the note underneath never depends on the animation.
 */
export function Statement({ animated }: StatementProps) {
  const band = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: band, offset: ['start start', 'end end'] });
  const [shown, setShown] = useState(0);

  const lines = [copy('land.statement.lead'), copy('land.statement.accent')];
  const total = lines.reduce((sum, line) => sum + line.replace(/ /g, '').length, 0);

  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    if (!animated) return;
    const reached = Math.round(Math.min(1, Math.max(0, value)) * total);
    setShown((current) => (current === reached ? current : reached));
  });

  let cursor = 0;

  return (
    <div className="land-statement" ref={band} data-animated={animated ? 'yes' : 'no'}>
      <div className="land-statement__hold">
        <div className="land-wrap">
          <p className="land-statement__line">
            {lines.map((line, index) => {
              const words = line.split(' ');
              return (
                <Fragment key={line}>
                  <span
                    className="land-statement__word"
                    data-accent={index === 1 ? 'yes' : 'no'}
                  >
                    {words.map((word, wordIndex) => (
                      <span key={`${word}-${wordIndex}`}>
                        <span className="land-statement__slot">
                          {[...word].map((character, charIndex) => {
                            const reached = cursor < shown;
                            cursor += 1;
                            return (
                              <span
                                className="land-statement__char"
                                data-shown={reached ? 'yes' : 'no'}
                                key={`${character}-${charIndex}`}
                              >
                                {character}
                              </span>
                            );
                          })}
                        </span>
                        {wordIndex === words.length - 1 ? null : (
                          <span className="land-statement__space"> </span>
                        )}
                      </span>
                    ))}
                  </span>
                  {index < lines.length - 1 ? ' ' : null}
                </Fragment>
              );
            })}
          </p>
          <p className="land-statement__note">{copy('land.statement.note')}</p>
        </div>
      </div>
    </div>
  );
}