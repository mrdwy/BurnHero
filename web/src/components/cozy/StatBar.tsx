import type { HTMLAttributes } from 'react';
import './cozy.css';

export type StatBarProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  label: string;
  value: number;
  max?: number;
  variant?: 'hunger' | 'clean' | 'energy' | 'mood';
};

export function StatBar({ label, value, max = 100, variant = 'hunger', className = '', ...props }: StatBarProps) {
  const limit = Number.isFinite(max) && max > 0 ? max : 100;
  const current = Math.max(0, Math.min(limit, Number.isFinite(value) ? value : 0));
  return (
    <div {...props} className={`cozy-stat cozy-stat--${variant} ${className}`}>
      <div className="cozy-stat__label">
        <span>{label}</span>
        <span className="cozy-stat__value">{current}/{limit}</span>
      </div>
      <div className="cozy-stat__track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={current}>
        <div className="cozy-stat__fill" style={{ width: `${current / limit * 100}%` }} />
      </div>
    </div>
  );
}
