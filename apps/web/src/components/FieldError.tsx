import { Icon } from '@taskflow/ui';

export function FieldError({ id, children }: { id: string; children: string | null | undefined }) {
  if (!children) return null;
  return (
    <span className="err" id={id} role="alert">
      <Icon name="alert" size="xs" />
      {children}
    </span>
  );
}
