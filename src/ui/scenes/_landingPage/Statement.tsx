import { motion, useScroll, useTransform } from 'framer-motion';
import type { MotionValue } from 'framer-motion';
import { useRef } from 'react';
import { copy } from '../../session/copy';

export interface StatementProps {
  /** False renders the sentence solid: reduced motion, or the config switch. */
  animated: boolean;
}

/**
 * The old landing page's own sentence, restored in the template's centred statement style.
 * Each word fades up as the band crosses the screen, in the order you read it. Only opacity and
 * movement change, so the project's motion rule holds; nothing about the words depends on script.
 */
export function Statement({ animated }: StatementProps) {
  const band = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: band, offset: ['start 0.9', 'start 0.25'] });

  const words = [copy('land.statement.lead'), copy('land.statement.accent')];

  return (
    <div className="land-statement" ref={band} data-animated={animated ? 'yes' : 'no'}>
      <div className="land-wrap">
        <p className="land-statement__line">
          {words.map((sentence, line) => (
            <span key={sentence} className="land-statement__word" data-accent={line === 1 ? 'yes' : 'no'}>
              {sentence.split(' ').map((word, index) => (
                <span className="land-statement__slot" key={`${word}-${index}`}>
                  {animated ? (
                    <Word progress={scrollYProgress} lead={line === 1 ? 0.45 : 0} span={0.5}>
                      {word}
                    </Word>
                  ) : (
                    word
                  )}{' '}
                </span>
              ))}
            </span>
          ))}
        </p>
        <p className="land-statement__note">{copy('land.statement.note')}</p>
      </div>
    </div>
  );
}

/** One word: opacity and a small rise, staggered by its place in the sentence. */
function Word({
  progress,
  lead,
  span,
  children,
}: {
  progress: MotionValue<number>;
  lead: number;
  span: number;
  children: string;
}) {
  const start = lead;
  const opacity = useTransform(progress, [start, start + span], [0.12, 1]);
  const y = useTransform(progress, [start, start + span], [6, 0]);

  return (
    <motion.span className="land-statement__text" style={{ opacity, y }}>
      {children}
    </motion.span>
  );
}
