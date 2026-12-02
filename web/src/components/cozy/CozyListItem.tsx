import type { HTMLAttributes, MouseEventHandler, ReactNode } from 'react';
import './cozy.css';

export type CozySquareIcon =
  | 'play-tan' | 'plus-tan' | 'plus-cream' | 'plus-brown'
  | 'minus-cream' | 'check-cream' | 'check-brown'
  | 'dollar-tan' | 'cross-cream' | 'quest-cream';

export type CozyListItemProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  title: ReactNode;
  subtitle: ReactNode;
  icon: {
    src: string;
    width: number;
    height: number;
    scale?: 1 | 2 | 3 | 4;
    alt?: string;
  };
  action: {
    icon: CozySquareIcon;
    label: string;
    onClick?: MouseEventHandler<HTMLButtonElement>;
    disabled?: boolean;
  };
  completed?: boolean;
};

export function CozyListItem({ title, subtitle, icon, action, completed = false, className = '', ...props }: CozyListItemProps) {
  const scale = icon.scale ?? 1;
  return (
    <div {...props} className={`cozy-list-item ${className}`} data-completed={completed}>
      <img className="cozy-list-item__icon" src={icon.src} width={icon.width * scale} height={icon.height * scale} alt={icon.alt ?? ''} />
      <div className="cozy-list-item__text">
        <div className="cozy-list-item__title">{title}</div>
        <div className="cozy-list-item__subtitle">{subtitle}</div>
      </div>
      <button className="cozy-list-item__action" type="button" aria-label={action.label} disabled={action.disabled} onClick={action.onClick}>
        <img src={`/assets/cozy/ui/sq-${action.icon}.png`} width={28} height={28} alt="" />
      </button>
    </div>
  );
}
