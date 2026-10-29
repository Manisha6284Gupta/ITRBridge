import { MoneyFig } from '../components/MoneyFig';
import { ThemeToggle } from '../components/ThemeToggle';
import { useMotionPrefs } from '../motion/reduced';
import { copy } from '../session/copy';
import type { CopyKey } from '../session/copy.types';
import { Trailer } from './_trailer';
import pricing from '../../../data/ui/pricing.en.json';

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
        <span className="landing__theme">
          <ThemeToggle />
        </span>
      </header>

      <Trailer reduced={reduced} />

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

function PriceCard({ card }: { card: Pricing }) {
  return (
    <section
      className="landing__price"
      id="price"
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
          <li key={rule}>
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
