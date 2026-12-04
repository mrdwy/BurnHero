import type { HTMLAttributes, ReactNode } from 'react';
import './cozy.css';

export type SectionHeaderProps = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> & {
  title: ReactNode;
  trailing?: ReactNode;
};

export function SectionHeader({ title, trailing, className = '', ...props }: SectionHeaderProps) {
  return (
    <div {...props} className={`cozy-section-header ${className}`}>
      <h2 className="cozy-section-header__title">{title}</h2>
      {trailing != null && <div className="cozy-section-header__trailing">{trailing}</div>}
    </div>
  );
}
