import { motion, useTransform, type MotionValue } from 'framer-motion';
import { formatRupees } from './format';

export interface MoneyFigProps {
  paise: number | MotionValue<number>;
  className?: string;
}

export function MoneyFig({ paise, className }: MoneyFigProps) {
  if (typeof paise !== 'number') return <RollingFig value={paise} className={className} />;
  return <span className={figureClass(className)}>{formatRupees(paise)}</span>;
}

function RollingFig({ value, className }: { value: MotionValue<number>; className?: string }) {
  const text = useTransform(value, (latest) => formatRupees(Math.round(latest)));
  return <motion.span className={figureClass(className)}>{text}</motion.span>;
}

function figureClass(className?: string): string {
  return className ? `ledger-figure ${className}` : 'ledger-figure';
}
