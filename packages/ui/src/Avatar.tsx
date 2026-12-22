export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function Avatar({ name, size = '' }: { name: string; size?: '' | 's' | 'l' | 'xl' }) {
  return (
    <span className={['av', size].filter(Boolean).join(' ')} style={{ background: 'var(--blue)' }} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}
