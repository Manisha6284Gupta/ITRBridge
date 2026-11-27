import type { CSSProperties } from 'react';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { LANDING, type LandingConfig } from './contract';

const LABEL: Record<string, CopyKey> = {
  ledger: 'land.palette.ledger',
  paper: 'land.palette.paper',
  midnight: 'land.palette.midnight',
  plum: 'land.palette.plum',
};

export interface PaletteSwitcherProps {
  value: string;
  onChange: (palette: string) => void;
  config?: LandingConfig;
}

/** Four colour pairs; the visitor can compare them without editing CSS or reloading. */
export function PaletteSwitcher({ value, onChange, config = LANDING }: PaletteSwitcherProps) {
  return (
    <div className="land-palettes" role="radiogroup" aria-label={copy('land.palette.label')}>
      {Object.keys(config.palettes).map((name) => {
        const pair = config.palettes[name];
        const theme = config.presets[pair.light];
        const label = copy(LABEL[name] ?? 'land.palette.label');
        return (
          <button
            key={name}
            type="button"
            role="radio"
            className="land-palette"
            data-palette={name}
            data-selected={value === name ? 'true' : 'false'}
            aria-checked={value === name}
            aria-label={label}
            title={label}
            style={{
              background: `linear-gradient(135deg, ${theme.bg} 50%, ${theme.accent} 50%)`,
            } as CSSProperties}
            onClick={() => onChange(name)}
          />
        );
      })}
    </div>
  );
}
