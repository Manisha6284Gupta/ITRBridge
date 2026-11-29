import { useId, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useMotionPrefs } from '../../motion/reduced';
import { SPRING } from '../../motion/tokens';
import { copy } from '../../session/copy';
import { formatRupees } from '../MoneyFig/format';
import { Icon } from '../Icon';

export interface CollapsibleCardProps {
  title: string;
  summary?: string;
  count?: number;
  subtotalPaise?: number | null;
  subtotalNote?: string;
  status?: { label: string; tone: 'complete' | 'missing' | 'idle' };
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export function CollapsibleCard({
  title,
  summary,
  count,
  subtotalPaise,
  subtotalNote,
  status,
  defaultOpen = true,
  open,
  onOpenChange,
  children,
}: CollapsibleCardProps) {
  const generatedId = useId();
  const titleId = `${generatedId}-title`;
  const bodyId = `${generatedId}-body`;
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = open ?? internalOpen;
  const { reduced } = useMotionPrefs();
  const transition = reduced ? { duration: 0 } : SPRING.settle;
  const countText =
    count === undefined
      ? undefined
      : count === 1
        ? copy('collapsible.countOne')
        : copy('collapsible.count', { count });

  function toggle() {
    const next = !isOpen;
    if (open === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  }

  return (
    <motion.section
      className="collapsible-card"
      data-open={isOpen ? 'true' : 'false'}
      aria-labelledby={titleId}
      layout={reduced ? false : true}
      transition={transition}
    >
      <button
        type="button"
        className="collapsible-card__header"
        aria-expanded={isOpen}
        aria-controls={bodyId}
        aria-label={isOpen ? copy('collapsible.collapse', { title }) : copy('collapsible.expand', { title })}
        onClick={toggle}
      >
        <span className="collapsible-card__titles">
          <span className="collapsible-card__title-row">
            <span className="collapsible-card__title" id={titleId}>
              {title}
            </span>
            {status === undefined ? null : (
              <span className="collapsible-card__status" data-tone={status.tone}>
                {status.label}
              </span>
            )}
          </span>
          {summary === undefined && countText === undefined ? null : (
            <span className="collapsible-card__meta">
              {summary === undefined ? null : <span>{summary}</span>}
              {countText === undefined ? null : <span>{countText}</span>}
            </span>
          )}
        </span>
        {subtotalPaise === undefined || subtotalPaise === null ? (
          subtotalNote === undefined ? null : (
            <span className="collapsible-card__figures">
              <span className="collapsible-card__subtotal-note">{subtotalNote}</span>
            </span>
          )
        ) : (
          <span className="collapsible-card__figures">
            <span className="collapsible-card__subtotal">{formatRupees(subtotalPaise)}</span>
            {subtotalNote === undefined ? null : (
              <span className="collapsible-card__subtotal-note">{subtotalNote}</span>
            )}
          </span>
        )}
        <motion.span
          className="collapsible-card__chevron"
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={transition}
          aria-hidden="true"
        >
          <Icon name="chevron" />
        </motion.span>
      </button>
      {isOpen ? (
        <motion.div
          id={bodyId}
          className="collapsible-card__body"
          role="region"
          aria-labelledby={titleId}
          layout={reduced ? false : true}
          initial={reduced ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transition}
        >
          {children}
        </motion.div>
      ) : null}
    </motion.section>
  );
}
