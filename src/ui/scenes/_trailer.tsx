import { motion, useScroll, useTransform } from 'framer-motion';
import type { MotionValue } from 'framer-motion';
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { headlineLine, headlineLines } from '../motion/variants';
import { copy } from '../session/copy';
import type { CopyKey } from '../session/copy.types';

export const TRAILER_SCENES: readonly string[] = [
  'hero',
  'drop',
  'assembly',
  'fight',
  'file',
  'door',
];

const CHAPTERS: ReadonlyArray<{ id: string; kicker: CopyKey; line: CopyKey }> = [
  { id: 'drop', kicker: 'landing.scene.drop.kicker', line: 'landing.scene.drop.line' },
  { id: 'assembly', kicker: 'landing.scene.assembly.kicker', line: 'landing.scene.assembly.line' },
  { id: 'fight', kicker: 'landing.scene.fight.kicker', line: 'landing.scene.fight.line' },
  { id: 'file', kicker: 'landing.scene.file.kicker', line: 'landing.scene.file.line' },
  { id: 'door', kicker: 'landing.scene.door.kicker', line: 'landing.scene.door.line' },
];

/** The drift each scene travels across its own slice of the scroll. */
export function sceneDrift(
  index: number,
  total: number,
  px: number,
): { input: number[]; output: number[] } {
  return { input: [index / total, (index + 1) / total], output: [px, -px] };
}

export interface TrailerProps {
  reduced: boolean;
}

export function Trailer({ reduced }: TrailerProps) {  const track = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] });

  return (
    <main className="landing__trailer" data-pinned={reduced ? 'no' : 'yes'} ref={track}>
      <Scene id="hero" index={0} progress={scrollYProgress} reduced={reduced}>
        <Hero reduced={reduced} />
      </Scene>

      {CHAPTERS.map((chapter, offset) => (
        <Scene
          key={chapter.id}
          id={chapter.id}
          index={offset + 1}
          progress={scrollYProgress}
          reduced={reduced}
        >
          <Chapter kicker={copy(chapter.kicker)} line={copy(chapter.line)}>
            {chapter.id === 'door' ? <DoorLink /> : null}
          </Chapter>
        </Scene>
      ))}
    </main>
  );
}

function Scene({
  id,
  index,
  progress,
  reduced,
  children,
}: {
  id: string;
  index: number;
  progress: MotionValue<number>;
  reduced: boolean;
  children: ReactNode;
}) {
  const { input, output } = sceneDrift(index, TRAILER_SCENES.length, 24);
  const y = useTransform(progress, input, output);

  return (
    <div className="trailer__hold" data-hold={id}>
      <motion.section
        className="trailer__scene"
        data-trailer-scene={id}
        style={reduced ? undefined : { y }}
      >
        {children}
      </motion.section>
    </div>
  );
}

export function Hero({ reduced }: { reduced: boolean }) {
  return (
    <>
      <motion.h1
        className="landing__headline"
        variants={headlineLines}
        initial={reduced ? false : 'hidden'}
        animate="visible"
      >
        <motion.span className="landing__headline-lead" variants={headlineLine}>
          {copy('landing.headline.lead')}
        </motion.span>
        <motion.span className="landing__headline-accent" variants={headlineLine}>
          {copy('landing.headline.accent')}
        </motion.span>
      </motion.h1>

      <p className="landing__oneliner">{copy('landing.oneliner')}</p>
      <DoorLink />
    </>
  );
}

function Chapter({
  kicker,
  line,
  children,
}: {
  kicker: string;
  line: string;
  children?: ReactNode;
}) {
  return (
    <>
      <p className="landing__kicker">{kicker}</p>
      <p className="landing__line">{line}</p>
      {children}
    </>
  );
}

function DoorLink() {
  return (
    <a className="landing__door" href="/app">
      {copy('landing.cta')}
    </a>
  );
}
