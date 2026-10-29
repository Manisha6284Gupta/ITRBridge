import { motion, useScroll, useTransform } from 'framer-motion';
import type { MotionValue } from 'framer-motion';
import { useRef } from 'react';
import type { ReactNode } from 'react';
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
  // Even slices (i/total), while the holds actually occupy i·2/11 of the scroll range. The
  // difference is at most a few percent and the drift is ±24px. Beats must finish inside the
  // window the scene is actually stuck for; see `Figure`.
  return { input: [index / total, (index + 1) / total], output: [px, -px] };
}

export interface TrailerProps {
  reduced: boolean;
}

export function Trailer({ reduced }: TrailerProps) {
  const track = useRef<HTMLElement>(null);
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
        <Figure id={id} progress={progress} start={input[0]} end={input[1]} reduced={reduced} />
      </motion.section>
    </div>
  );
}

export type SceneFigure = 'zone' | 'receipt' | 'bars' | 'json' | 'chevron';

/** The decorative beat each scene owns; the hero carries copy only. */
export function sceneFigure(id: string): SceneFigure | null {
  switch (id) {
    case 'drop':
      return 'zone';
    case 'assembly':
      return 'receipt';
    case 'fight':
      return 'bars';
    case 'file':
      return 'json';
    case 'door':
      return 'chevron';
    default:
      return null;
  }
}

/** Each element of a beat travels its own stagger of the scene's scroll slice. */
function beatSpan(start: number, end: number, offset: number, count: number): number[] {
  const step = (end - start) / count;
  return [start + step * offset, Math.min(end, start + step * offset + step * 1.6)];
}
interface BeatProps {
  progress: MotionValue<number>;
  start: number;
  end: number;
  reduced: boolean;
}

function Sheet({ progress, start, end, offset, reduced }: BeatProps & { offset: number }) {
  const y = useTransform(progress, beatSpan(start, end, offset, 3), [-18, 0]);

  return <motion.div className="trailer__sheet" style={reduced ? undefined : { y }} />;
}

function ReceiptRow({ progress, start, end, offset, reduced }: BeatProps & { offset: number }) {
  const scaleX = useTransform(progress, beatSpan(start, end, offset, 4), [0, 1]);

  return <motion.div className="trailer__receipt-row" style={reduced ? undefined : { scaleX }} />;
}

function Bar({
  progress,
  start,
  end,
  side,
  reduced,
}: BeatProps & { side: 'old' | 'new' }) {
  const scaleY = useTransform(progress, [start, end], [0.2, 1]);

  return (
    <motion.div className="trailer__bar" data-side={side} style={reduced ? undefined : { scaleY }} />
  );
}

function Figure({ id, progress, start, end, reduced }: BeatProps & { id: string }) {
  const beat = sceneFigure(id);
  if (beat === null) return null;

  // The scene is stuck only while its hold scrolls past: half of a 200svh hold for a 100svh
  // scene. A beat that finishes after that plays while the scene is already being pushed away.
  const settled = start + (end - start) * 0.5;

  return (
    <div className="trailer__figure" data-figure={beat} aria-hidden="true">
      {beat === 'zone' ? (
        <div className="trailer__zone">
          {[0, 1, 2].map((offset) => (
            <Sheet
              key={offset}
              progress={progress}
              start={start}
              end={settled}
              offset={offset}
              reduced={reduced}
            />
          ))}
        </div>
      ) : null}

      {beat === 'receipt' ? (
        <div className="trailer__receipt">
          {[0, 1, 2, 3].map((offset) => (
            <ReceiptRow
              key={offset}
              progress={progress}
              start={start}
              end={settled}
              offset={offset}
              reduced={reduced}
            />
          ))}
        </div>
      ) : null}

      {beat === 'bars' ? (
        <div className="trailer__bars">
          <Bar progress={progress} start={start} end={settled} side="old" reduced={reduced} />
          <Bar progress={progress} start={start} end={settled} side="new" reduced={reduced} />
        </div>
      ) : null}

      {beat === 'json' ? (
        <div className="trailer__json">
          {[0, 1, 2, 3, 4, 5].map((line) => (
            <div key={line} className="trailer__json-line" data-line={line} />
          ))}
        </div>
      ) : null}

      {beat === 'chevron' ? <div className="trailer__chevron" /> : null}
    </div>
  );
}

export function Hero({ reduced }: { reduced: boolean }) {
  return (
    <>
      {/* CSS animates this, not JavaScript: with scripts off a framer `initial` renders
          `opacity: 0` into the markup and nothing ever clears it, leaving a blank hero. */}
      <h1 className="landing__headline" data-hero-headline={reduced ? 'static' : 'in'}>
        <span className="landing__headline-lead">{copy('landing.headline.lead')}</span>
        <span className="landing__headline-accent">{copy('landing.headline.accent')}</span>
      </h1>

      <p className="landing__oneliner">{copy('landing.oneliner')}</p>
      <a className="landing__price-jump" href="#price">
        {copy('landing.price.jump')}
      </a>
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
