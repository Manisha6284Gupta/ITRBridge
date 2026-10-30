import { useEffect, useState } from 'react';
import pricing from '../../../../data/ui/pricing.en.json';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { Calculator } from './Calculator';
import { FormPicker } from './FormPicker';
import { IncomeTabs } from './IncomeTabs';
import { ScrollStage } from './ScrollStage';
import { Statement } from './Statement';
import { useDarkTheme } from './darkTheme';
import {
  DEMO_READY,
  DEMO_REFUND_PAISE,
  DEMO_ROWS,
  DEMO_STEPS,
  FAQ,
  MARQUEE,
  MISTAKES,
  SCHEDULES,
  STATS,
} from './data';
import {
  LANDING,
  themeFor,
  themeStyle,
  type BlockId,
  type LandingConfig,
} from './contract';
import { FactIcon, type FactShape } from './FactIcon';
import { PapersTable } from './PapersTable';
import { useGrowPanel } from './useGrowPanel';

interface PriceRow {
  form: string;
  pricePaise: number;
  whyKey: CopyKey;
}

interface Pricing {
  unlocked: boolean;
  rows: PriceRow[];
  rules: CopyKey[];
  walls: CopyKey[];
}

const CARD = pricing as unknown as Pricing;

/** Rupees without the formatter's dependency on paise rounding, for the example cards. */
function rupees(paise: number): string {
  const whole = Math.round(paise / 100);
  const digits = String(whole);
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  return `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${tail}`;
}

// --- the chrome --------------------------------------------------------------

function Notice() {
  return (
    <div className="land-notice">
      <p className="land-notice__text">{copy('land.notice.text')}</p>
      <a className="land-notice__link" href="#land-form">
        {copy('land.notice.link')}
      </a>
    </div>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = (): void => setScrolled(window.scrollY > 6);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className="land-header" data-scrolled={scrolled ? 'yes' : 'no'}>
      <div className="land-wrap land-header__bar">
        <a className="land-brand" href="#land-top" aria-label={copy('app.name')}>
          <span className="land-brand__mark" aria-hidden="true" />
          <span className="land-brand__name">{copy('app.name')}</span>
        </a>

        <nav className="land-nav" aria-label={copy('land.a11y.primary')}>
          <a className="land-nav__link" href="#land-steps">
            {copy('land.nav.how')}
          </a>
          <a className="land-nav__link" href="#land-form">
            {copy('land.nav.form')}
          </a>
          <a className="land-nav__link" href="#land-calc">
            {copy('land.nav.calc')}
          </a>
          <a className="land-nav__link" href="#land-price">
            {copy('land.nav.price')}
          </a>
        </nav>

        <div className="land-header__actions">
          <ThemeToggle />
          <a className="land-btn land-btn--primary land-btn--sm" href="/app">
            {copy('land.nav.start')}
          </a>
          <button
            type="button"
            className="land-burger"
            aria-expanded={open}
            aria-controls="land-mobile-nav"
            aria-label={open ? copy('land.mnav.close') : copy('land.mnav.open')}
            onClick={() => setOpen((value) => !value)}
          >
            <span className="land-burger__bar" aria-hidden="true" />
            <span className="land-burger__bar" aria-hidden="true" />
            <span className="land-burger__bar" aria-hidden="true" />
          </button>
        </div>
      </div>

      <nav className="land-mnav" id="land-mobile-nav" aria-label={copy('land.a11y.mobile')} hidden={!open}>
        <a className="land-mnav__link" href="#land-steps" onClick={() => setOpen(false)}>
          {copy('land.nav.how')}
        </a>
        <a className="land-mnav__link" href="#land-form" onClick={() => setOpen(false)}>
          {copy('land.nav.form')}
        </a>
        <a className="land-mnav__link" href="#land-calc" onClick={() => setOpen(false)}>
          {copy('land.nav.calc')}
        </a>
        <a className="land-mnav__link" href="#land-price" onClick={() => setOpen(false)}>
          {copy('land.nav.price')}
        </a>
        <a className="land-btn land-btn--primary land-btn--block" href="/app">
          {copy('land.hero.start')}
        </a>
      </nav>
    </header>
  );
}

// --- the hero ---------------------------------------------------------------

function DemoCard() {
  return (
    <div className="land-demo" role="img" aria-label={copy('land.a11y.demo')}>
      <div className="land-demo__bar">
        <span className="land-demo__brand">{copy('app.name')}</span>
        <span className="land-demo__path">{copy('land.demo.path')}</span>
        <span className="land-demo__saved">{copy('land.demo.saved')}</span>
      </div>

      <div className="land-demo__body">
        <aside className="land-demo__rail">
          <div className="land-ring">
            <svg className="land-ring__svg" viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" fill="none" stroke="var(--land-line)" strokeWidth="11" />
              <circle
                className="land-ring__arc"
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="var(--land-accent)"
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray="326.7"
                strokeDashoffset={326.7 * (1 - DEMO_READY / 100)}
                transform="rotate(-90 60 60)"
              />
            </svg>
            <div>
              <span className="land-ring__num">{DEMO_READY}%</span>
              <span className="land-ring__cap">{copy('land.demo.readiness')}</span>
            </div>
          </div>

          <ol className="land-demo__steps">
            {DEMO_STEPS.map((step, index) => (
              <li
                key={step}
                className="land-demo__step"
                data-state={index < 2 ? 'done' : index === 2 ? 'active' : 'todo'}
              >
                <span className="land-demo__dot" aria-hidden="true">
                  {index < 2 ? '✓' : index + 1}
                </span>
                {copy(step)}
              </li>
            ))}
          </ol>
        </aside>

        <div className="land-demo__main">
          <div className="land-demo__head">
            <div>
              <h3 className="land-demo__h">{copy('land.demo.head')}</h3>
              <p className="land-demo__sub">{copy('land.demo.sub')}</p>
            </div>
            <span className="land-demo__tag">{copy('land.demo.badge')}</span>
          </div>

          <div className="land-checks">
            {DEMO_ROWS.map((row) => (
              <div className="land-check" key={row.title} data-tone={row.tone}>
                <span className="land-check__ic" aria-hidden="true" />
                <span>
                  <span className="land-check__title">{copy(row.title)}</span>
                  <span className="land-check__sub">{copy(row.sub)}</span>
                </span>
                <span className="land-check__state">{copy(row.state)}</span>
              </div>
            ))}
          </div>

          <div className="land-demo__refund">
            <div>
              <span className="land-demo__refund-label">{copy('land.demo.refund.label')}</span>
              <span className="land-demo__refund-num">₹{rupees(DEMO_REFUND_PAISE)}</span>
              <span className="land-demo__refund-sub">{copy('land.demo.refund.sub')}</span>
            </div>
            <div className="land-demo__bar-track">
              <i className="land-demo__bar-fill" />
            </div>
          </div>
        </div>
      </div>

      <div className="land-demo__foot">{copy('land.demo.foot')}</div>
    </div>
  );
}

function Hero({ grown }: { grown: boolean }) {
  const hero = useGrowPanel(grown);

  return (
    <section className="land-hero" id="land-top" ref={hero}>
      <div className="land-box">
        <div className="land-hero__copy">
          <p className="land-pill">
            <span className="land-pill__tag">{copy('land.hero.pillTag')}</span>
            <span>{copy('land.hero.pill')}</span>
          </p>

          <h1 className="land-h1">
            <span className="land-h1__lead">{copy('land.hero.title.lead')}</span>{' '}
            <em className="land-h1__accent">{copy('land.hero.title.accent')}</em>
          </h1>

          <p className="land-hero__sub">{copy('land.hero.sub')}</p>

          <div className="land-hero__actions">
            <a className="land-btn land-btn--primary" href="/app">
              {copy('land.hero.start')}
            </a>
            <a className="land-btn land-btn--ghost" href="#land-form">
              {copy('land.hero.find')}
            </a>
          </div>

          <p className="land-hero__meta">
            {LANDING.heroFacts.map((fact) => (
              <span className="land-fact" key={fact.copy}>
                <FactIcon shape={fact.shape as FactShape} />
                {copy(fact.copy as CopyKey)}
              </span>
            ))}
          </p>
        </div>

        <div className="land-hero__stage">
          <div className="land-float land-float--a">
            <span className="land-float__title">{copy('land.float.form16.title')}</span>
            <span className="land-float__sub">{copy('land.float.form16.sub')}</span>
          </div>
          <div className="land-float land-float--b">
            <span className="land-float__title">{copy('land.float.checked.title')}</span>
            <span className="land-float__sub">{copy('land.float.checked.sub')}</span>
          </div>
          <DemoCard />
        </div>
      </div>
    </section>
  );
}

// --- the static bands -------------------------------------------------------

/**
 * The drifting dot field behind a dark band. Pure decoration: hidden from screen readers and
 * drawn in CSS, so it never delays the words and never animates anything but its own transform.
 */
function Dots() {
  return (
    <div className="land-dots" aria-hidden="true">
      <div className="land-dots__layer land-dots__layer--far" />
      <div className="land-dots__layer land-dots__layer--near" />
    </div>
  );
}

function Sources() {
  return (
    <section className="land-strip" aria-label={copy('land.a11y.marquee')}>
      <p className="land-strip__label">{copy('land.marquee.label')}</p>
      <div className="land-marquee">
        <div className="land-marquee__track">
          {[0, 1].map((pass) => (
            <ul className="land-marquee__group" key={pass} aria-hidden={pass === 1 ? 'true' : undefined}>
              {MARQUEE.map((item) => (
                <li className="land-marquee__item" key={item}>
                  {copy(item)}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}

function Schedules() {
  return (
    <section className="land-dark land-band">
      <Dots />
      <div className="land-wrap">
        <div className="land-head">
          <p className="land-eyebrow">{copy('land.band.eyebrow')}</p>
          <h2 className="land-h2">{copy('land.band.title')}</h2>
          <p className="land-lead">{copy('land.band.sub')}</p>
        </div>

        <div className="land-band__chips">
          {SCHEDULES.map((chip) => (
            <span className="land-band__chip" key={chip}>
              {copy(chip)}
            </span>
          ))}
        </div>

        <div className="land-band__stats">
          {STATS.map((stat) => (
            <div className="land-band__stat" key={stat.value}>
              <b>{copy(stat.value)}</b>
              <span>{copy(stat.cap)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Mistakes() {
  return (
    <section className="land-section">
      <div className="land-wrap">
        <div className="land-head">
          <p className="land-eyebrow">{copy('land.mistakes.eyebrow')}</p>
          <h2 className="land-h2">{copy('land.mistakes.title')}</h2>
          <p className="land-lead">{copy('land.mistakes.sub')}</p>
        </div>

        <div className="land-mistakes">
          {MISTAKES.map((item) => (
            <article className="land-mistake" key={item.title}>
              <div className="land-mistake__top">
                <span className="land-mistake__num">{item.num}</span>
                <h3 className="land-mistake__title">{copy(item.title)}</h3>
              </div>
              <p className="land-mistake__body">{copy(item.body)}</p>
              <p className="land-mistake__fix">{copy(item.fix)}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section className="land-section" id="land-price">
      <div className="land-wrap">
        <div className="land-head land-head--center">
          <p className="land-eyebrow">{copy('land.price.eyebrow')}</p>
          <h2 className="land-h2">{copy('land.price.title')}</h2>
          <p className="land-lead">{copy('land.price.sub')}</p>
        </div>

        <div className="land-prices">
          {CARD.rows.map((row) => (
            <div className="land-price" key={row.form}>
              <span className="land-price__form">{row.form}</span>
              <b className="land-price__amount">₹{rupees(row.pricePaise)}</b>
              <span className="land-price__each">{copy('land.price.each')}</span>
              <p className="land-price__why">{copy(row.whyKey)}</p>
              <a className="land-price__link" href="/app">
                {copy('land.form.start', { form: row.form })}
              </a>
            </div>
          ))}
        </div>

        <ul className="land-rules">
          {CARD.rules.map((rule) => (
            <li className="land-rules__item" key={rule}>
              {copy(rule)}
            </li>
          ))}
        </ul>

        {CARD.unlocked ? null : <p className="land-price__note">{copy('land.price.note')}</p>}
      </div>
    </section>
  );
}

function Limits() {
  return (
    <section className="land-section land-section--tight">
      <div className="land-wrap">
        <h2 className="land-h2">{copy('land.limits.title')}</h2>
        <ul className="land-limits">
          {CARD.walls.map((wall) => (
            <li className="land-limits__item" key={wall}>
              {copy(wall)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="land-section" id="land-faq">
      <div className="land-wrap">
        <div className="land-head land-head--center">
          <p className="land-eyebrow">{copy('land.faq.eyebrow')}</p>
          <h2 className="land-h2">{copy('land.faq.title')}</h2>
        </div>

        <div className="land-faq">
          {FAQ.map((item, index) => (
            <details className="land-faq__item" key={item.q} open={index === 0}>
              <summary className="land-faq__q">{copy(item.q)}</summary>
              <p className="land-faq__a">{copy(item.a)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="land-dark land-close">
      <Dots />
      <div className="land-wrap land-close__inner">
        <p className="land-eyebrow">{copy('land.cta.eyebrow')}</p>
        <h2 className="land-h2">{copy('land.cta.title')}</h2>
        <p className="land-lead">{copy('land.cta.sub')}</p>
        <div className="land-hero__actions">
          <a className="land-btn land-btn--primary" href="/app">
            {copy('land.cta.start')}
          </a>
          <a className="land-btn land-btn--inverse" href="#land-form">
            {copy('land.cta.form')}
          </a>
        </div>
        <p className="land-fine land-close__fine">{copy('land.cta.fine')}</p>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="land-footer">
      <div className="land-wrap">
        <div className="land-footer__grid">
          <div>
            <span className="land-brand">
              <span className="land-brand__mark" aria-hidden="true" />
              <span className="land-brand__name">{copy('app.name')}</span>
            </span>
            <p className="land-footer__about">{copy('land.footer.about')}</p>
          </div>

          <div className="land-footer__col">
            <h3 className="land-footer__head">{copy('land.footer.links')}</h3>
            <ul className="land-footer__list">
              <li>
                <a className="land-footer__link" href="#land-steps">
                  {copy('land.nav.how')}
                </a>
              </li>
              <li>
                <a className="land-footer__link" href="#land-form">
                  {copy('land.nav.form')}
                </a>
              </li>
              <li>
                <a className="land-footer__link" href="#land-calc">
                  {copy('land.nav.calc')}
                </a>
              </li>
              <li>
                <a className="land-footer__link" href="#land-price">
                  {copy('land.nav.price')}
                </a>
              </li>
            </ul>
          </div>

          <div className="land-footer__col">
            <h3 className="land-footer__head">{copy('land.footer.forms')}</h3>
            <ul className="land-footer__list">
              {CARD.rows.map((row) => (
                <li key={row.form}>
                  <a className="land-footer__link" href="#land-form">
                    {row.form}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="land-footer__col">
            <h3 className="land-footer__head">{copy('land.footer.limits')}</h3>
            <ul className="land-footer__list">
              {CARD.walls.map((wall) => (
                <li className="land-footer__item" key={wall}>
                  {copy(wall)}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="land-footer__bottom">
          <p className="land-fine">{copy('land.footer.rights', { name: copy('app.name') })}</p>
        </div>
        <p className="land-fine land-footer__legal">{copy('land.footer.legal')}</p>
      </div>
    </footer>
  );
}

// --- the page ---------------------------------------------------------------

const BLOCKS: Record<BlockId, (pinned: boolean) => JSX.Element> = {
  notice: () => <Notice />,
  header: () => <Header />,
  hero: (pinned) => <Hero grown={pinned} />,
  sources: () => <Sources />,
  statement: (pinned) => <Statement animated={pinned} />,
  stage: (pinned) => (
    <section className="land-section" id="land-steps">
      <div className="land-wrap">
        <ScrollStage pinned={pinned} />
      </div>
    </section>
  ),
  formPicker: (pinned) => (
    <section className="land-section" id="land-form">
      <div className="land-wrap land-formstage" data-pinned={pinned ? 'yes' : 'no'}>
        <div className="land-formstage__hold">
          <div className="land-head land-head--wide">
            <p className="land-eyebrow">{copy('land.form.eyebrow')}</p>
            <h2 className="land-h2">{copy('land.form.title')}</h2>
            <p className="land-lead">{copy('land.form.sub')}</p>
          </div>
          <FormPicker />
        </div>
      </div>
    </section>
  ),
  papers: () => (
    <section className="land-section land-section--tight" id="land-papers">
      <div className="land-wrap">
        <div className="land-head">
          <p className="land-eyebrow">{copy('land.papers.eyebrow')}</p>
          <h2 className="land-h2">{copy('land.papers.title')}</h2>
          <p className="land-lead">{copy('land.papers.sub')}</p>
        </div>
        <PapersTable />
      </div>
    </section>
  ),
  schedules: () => <Schedules />,
  calculator: () => (
    <section className="land-section" id="land-calc">
      <div className="land-wrap">
        <div className="land-head">
          <p className="land-eyebrow">{copy('land.calc.eyebrow')}</p>
          <h2 className="land-h2">{copy('land.calc.title')}</h2>
          <p className="land-lead">{copy('land.calc.sub')}</p>
        </div>
        <Calculator />
      </div>
    </section>
  ),
  income: () => (
    <section className="land-section">
      <div className="land-wrap">
        <div className="land-head">
          <p className="land-eyebrow">{copy('land.tabs.eyebrow')}</p>
          <h2 className="land-h2">{copy('land.income.title')}</h2>
          <p className="land-lead">{copy('land.income.sub')}</p>
        </div>
        <IncomeTabs />
      </div>
    </section>
  ),
  mistakes: () => <Mistakes />,
  pricing: () => (
    <>
      <Pricing />
      <Limits />
    </>
  ),
  faq: () => <Faq />,
  closing: () => <Closing />,
  footer: () => <Footer />,
};

/**
 * Reveal-on-scroll is armed only after mount, and anything already on screen is marked seen in the
 * same frame. Without that order, a server-rendered page starts every band at opacity 0, so a
 * visitor with scripts blocked gets a blank page below the first screen.
 */
function useReveal(active: boolean): boolean {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!active) return;
    const blocks = [...document.querySelectorAll('.land-block')];
    const visible = (block: Element): boolean => block.getBoundingClientRect().top < window.innerHeight;

    for (const block of blocks) {
      if (visible(block)) block.setAttribute('data-seen', 'yes');
    }
    setArmed(true);

    if (typeof IntersectionObserver === 'undefined') {
      for (const block of blocks) block.setAttribute('data-seen', 'yes');
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute('data-seen', 'yes');
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -60px 0px' },
    );
    blocks.forEach((block) => {
      if (block.getAttribute('data-seen') !== 'yes') observer.observe(block);
    });
    return () => observer.disconnect();
  }, [active]);

  return armed;
}

/**
 * Bands that are already on screen at the top of the page, so hiding them to fade them in only
 * makes the first paint flicker. The header is also the sticky one: a `transform` on its wrapper
 * would trap it, and `position: sticky` cannot travel inside a parent with no spare height.
 */
const STATIC_BLOCKS: BlockId[] = ['notice', 'header', 'hero'];

export interface LandingRootProps {
  config?: LandingConfig;
}

/**
 * The landing page is a list of blocks from `data/ui/landing.en.json`. Reordering or removing a
 * band is a data edit; the theme is inline custom properties from the same file.
 */
export function LandingRoot({ config = LANDING }: LandingRootProps) {
  const { reduced } = useMotionPrefs();
  const revealing = config.motion.reveal && !reduced;
  const pinned = config.motion.scrollStage && !reduced;

  const armed = useReveal(revealing);
  const dark = useDarkTheme();
  const theme = themeFor(config, dark);

  return (
    <div
      className="land"
      data-motion={reduced ? 'reduced' : 'full'}
      data-reveal={armed ? 'yes' : 'no'}
      style={themeStyle(theme)}
    >
      {config.blocks.map((id) => (
        <div
          className="land-block"
          data-block={id}
          data-static={STATIC_BLOCKS.includes(id) ? 'yes' : 'no'}
          key={id}
        >
          {BLOCKS[id](pinned)}
        </div>
      ))}
    </div>
  );
}
