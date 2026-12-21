/** Phase tag for capabilities planned for a later phase (prototype `phase(n)`). */
export function Phase({ label }: { label: string }) {
  return <span className="phase">{label}</span>;
}
