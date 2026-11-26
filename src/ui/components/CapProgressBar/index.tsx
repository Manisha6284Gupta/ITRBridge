import { copy } from '../../session/copy';
import { formatRupees } from '../MoneyFig/format';

export interface CapProgressBarProps {
  label: string;
  usedPaise: number;
  capPaise: number;
}

export function CapProgressBar({ label, usedPaise, capPaise }: CapProgressBarProps) {
  const ratio = capPaise > 0 ? Math.min(1, Math.max(0, usedPaise / capPaise)) : usedPaise > 0 ? 1 : 0;
  const over = usedPaise > capPaise;
  const full = !over && capPaise > 0 && usedPaise === capPaise;
  const tone = over ? 'warn' : full ? 'brass' : 'seal';
  const usedText = copy('capProgress.used', {
    label,
    used: formatRupees(usedPaise),
    cap: formatRupees(capPaise),
  });

  return (
    <div className="cap-progress" data-tone={tone}>
      <p className="cap-progress__label">{usedText}</p>
      <div
        className="cap-progress__track"
        role="progressbar"
        aria-label={usedText}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
        aria-valuetext={usedText}
      >
        <div className="cap-progress__fill" style={{ transform: `scaleX(${ratio})` }} />
      </div>
      {over ? (
        <p className="cap-progress__status">
          {copy('capProgress.over', {
            amount: formatRupees(usedPaise - capPaise),
            limit: formatRupees(capPaise),
          })}
        </p>
      ) : full ? (
        <p className="cap-progress__status">{copy('capProgress.full')}</p>
      ) : null}
    </div>
  );
}
