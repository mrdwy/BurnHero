import type { HTMLAttributes } from 'react';
import './cozy.css';

const tabs = [
  { id: 'home', label: '小窝', src: 'ui/cat-bubble-cream.png', width: 21, height: 18 },
  { id: 'record', label: '＋记录', src: 'icons/tab-plus.png', width: 32, height: 32 },
  { id: 'rewards', label: '奖励', src: 'icons/paw-gold.png', width: 32, height: 32 },
  { id: 'plan', label: '计划', src: 'icons/tab-check.png', width: 32, height: 32 },
] as const;

export type CozyTab = typeof tabs[number]['id'];

export type CozyTabBarProps = Omit<HTMLAttributes<HTMLElement>, 'onChange' | 'children'> & {
  value: CozyTab;
  onChange: (tab: CozyTab) => void;
};

export function CozyTabBar({ value, onChange, className = '', ...props }: CozyTabBarProps) {
  return (
    <nav aria-label="主要导航" {...props} className={`cozy-tabbar ${className}`}>
      {tabs.map((tab) => (
        <button key={tab.id} type="button" className="cozy-tabbar__tab" aria-current={value === tab.id ? 'page' : undefined} onClick={() => onChange(tab.id)}>
          <span className="cozy-tabbar__icon">
            <img src={`/assets/cozy/${tab.src}`} width={tab.width} height={tab.height} alt="" />
          </span>
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}
