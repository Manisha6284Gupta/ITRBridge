import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import pricing from '../../../data/ui/pricing.en.json';
import { MoneyFig } from '../components/MoneyFig';
import { headlineLine, headlineLines } from '../motion/variants';
import { useMotionPrefs } from '../motion/reduced';
import { copy } from '../session/copy';
import type { CopyKey } from '../session/copy.types';

export interface PriceRow {
  form: string;
  pricePaise: number;
  whyKey: CopyKey;
}

/** `unlocked` is the founder's switch: the card prints, the checkout does not exist yet. */
export interface Pricing {
  unlocked: boolean;
  rows: PriceRow[];
  rules: CopyKey[];
  walls: CopyKey[];
}

export const BUILT_PRICING = pricing as unknown as Pricing;

const CHAPTERS: ReadonlyArray<{ id: string; kicker: CopyKey; line: CopyKey }> = [
  { id: 'drop', kicker: 'landing.scene.drop.kicker', line: 'landing.scene.drop.line' },
  { id: 'assembly', kicker: 'landing.scene.assembly.kicker', line: 'landing.scene.assembly.line' },
  { id: 'fight', kicker: 'landing.scene.fight.kicker', line: 'landing.scene.fight.line' },
  { id: 'file', kicker: 'landing.scene.file.kicker', line: 'landing.scene.file.line' },
  { id: 'door', kicker: 'landing.scene.door.kicker', line: 'landing.scene.door.line' },
];

export interface LandingRootProps {
  pricing?: Pricing;
}

export function LandingRoot({ pricing: card = BUILT_PRICING }: LandingRootProps) {
  const { reduced } = useMotionPrefs();

  return (
    <div className="landing" data-motion={reduced ? 'reduced' : 'full'}>
      {reduced ? null : (
        <>
          <div className="landing__sweep" data-ambient="sweep" aria-hidden="true" />
          <div className="landing__grain" data-ambient="grain" aria-hidden="true" />
        </>
      )}

      <header className="landing__wordmark">
        <span className="landing__name">{copy('app.name')}</span>
        <span className="landing__badge" data-badge="zero-bytes">
          {copy('landing.badge')}
        </span>
      </header>

      <main className="landing__trailer">
        <section className="landing__scene" data-trailer-scene="hero">
          <Hero reduced={reduced} />
        </section>

        {CHAPTERS.map((chapter) => (
          <section key={chapter.id} className="landing__scene" data-trailer-scene={chapter.id}>
            <Chapter kicker={copy(chapter.kicker)} line={copy(chapter.line)}>
              {chapter.id === 'door' ? <DoorLink /> : null}
            </Chapter>
          </section>
        ))}
      </main>

      <PriceCard card={card} />

      <section className="landing__walls" data-walls>
        <h2 className="landing__walls-title">{copy('landing.walls.title')}</h2>
        <ul className="landing__walls-list">
          {card.walls.map((wall) => (
            <li key={wall} className="landing__wall">
              {copy(wall)}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Hero({ reduced }: { reduced: boolean }) {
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
  children?: React.ReactNode;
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

function PriceCard({ card }: { card: Pricing }) {
  return (
    <section
      className="landing__price"
      data-price-card
      data-for-sale={card.unlocked ? 'yes' : 'no'}
    >
      <h2 className="landing__price-title">{copy('landing.price.title')}</h2>

      <ul className="landing__price-rows">
        {card.rows.map((row) => (
          <li key={row.form} className="landing__price-row">
            <span className="landing__price-form">{row.form}</span>
            <MoneyFig paise={row.pricePaise} className="landing__price-figure" />
            <span className="landing__price-per">{copy('price.perReturn')}</span>
            <span className="landing__price-why">{copy(row.whyKey)}</span>
          </li>
        ))}
      </ul>

      <ol className="landing__price-rules">
        {card.rules.map((rule) => (
          <li key={rule} className="landing__price-rule">
            {copy(rule)}
          </li>
        ))}
      </ol>

      {card.unlocked ? null : (
        <p className="landing__price-gate" data-not-for-sale="yes">
          {copy('landing.price.notForSale')}
        </p>
      )}
    </section>
  );
}
