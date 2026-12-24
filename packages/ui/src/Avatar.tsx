export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** RACI-6: the crown marks the Owner. */
const Crown = () => (
  <svg className="crown" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="11.5" fill="var(--surface)" />
    <path d="M5 16.5 4 8l4.6 3.6L12 6l3.4 5.6L20 8l-1 8.5z" fill="#F2B21B" stroke="#C88C05" strokeWidth="1.2" />
  </svg>
);

export function Avatar({ name, size = '', crown }: { name: string; size?: '' | 's' | 'l' | 'xl'; crown?: boolean }) {
  return (
    <span className={['av', size].filter(Boolean).join(' ')} style={{ background: 'var(--blue)' }} aria-hidden="true">
      {initialsOf(name)}
      {crown ? <Crown /> : null}
    </span>
  );
}
