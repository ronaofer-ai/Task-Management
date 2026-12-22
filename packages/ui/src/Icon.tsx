import { DIRECTIONAL_ICONS, ICON_PATHS, type IconName } from './icons.js';

export interface IconProps {
  name: IconName;
  size?: '' | 'xs' | 's' | 'l' | 'xl';
}

/** Decorative icon. Always pair it with text or an aria-label on the control. */
export function Icon({ name, size = '' }: IconProps) {
  const cls = ['ic', size, DIRECTIONAL_ICONS.has(name) ? 'flip' : ''].filter(Boolean).join(' ');
  return (
    <svg className={cls} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
