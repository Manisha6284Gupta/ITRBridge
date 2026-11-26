import { useId, useRef, type KeyboardEvent } from 'react';
import { motion } from 'framer-motion';
import { useMotionPrefs } from '../../motion/reduced';
import { SPRING } from '../../motion/tokens';

export interface PillOption {
  value: string;
  label: string;
}

export interface PillSelectProps {
  label: string;
  value: string | null;
  options: readonly PillOption[];
  onChange: (value: string) => void;
  layoutId?: string;
}

export function PillSelect({ label, value, options, onChange, layoutId }: PillSelectProps) {
  const generatedId = useId();
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { reduced } = useMotionPrefs();
  const selectedIndex = options.findIndex((option) => option.value === value);

  function keyDown(index: number, event: KeyboardEvent<HTMLButtonElement>) {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const from = selectedIndex >= 0 ? selectedIndex : index;
    let next = from;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (from + 1) % options.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (from - 1 + options.length) % options.length;
    } else if (event.key === 'Home') next = 0;
    else next = options.length - 1;
    onChange(options[next].value);
    optionRefs.current[next]?.focus();
  }

  return (
    <div className="pill-select" role="radiogroup" aria-label={label}>
      <span className="pill-select__label">{label}</span>
      <div className="pill-select__options">
        {options.map((option, index) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              ref={(node) => {
                optionRefs.current[index] = node;
              }}
              type="button"
              role="radio"
              className="pill-select__option"
              data-option={option.value}
              data-selected={selected ? 'true' : 'false'}
              aria-checked={selected}
              tabIndex={selected || (selectedIndex === -1 && index === 0) ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => keyDown(index, event)}
            >
              {selected ? (
                <motion.span
                  className="pill-select__indicator"
                  layoutId={layoutId ?? generatedId}
                  layout={reduced ? false : 'position'}
                  transition={reduced ? { duration: 0 } : SPRING.snappy}
                  aria-hidden="true"
                />
              ) : null}
              <span className="pill-select__text">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
