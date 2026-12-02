import type { HTMLAttributes } from 'react';
import './cozy.css';

export type CozyPanelProps = HTMLAttributes<HTMLDivElement> & {
  variant?: 'plain' | 'clip';
};

export function CozyPanel({ variant = 'plain', className = '', children, ...props }: CozyPanelProps) {
  return (
    <div {...props} className={`cozy-panel cozy-panel--${variant} ${className}`}>
      {children}
    </div>
  );
}
