/** The product mark (the only gradient in the system lives in `.logo-mark`). */
export function LogoMark() {
  return (
    <span className="logo-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d="M4 7h7M4 12h11M4 17h6M15 15.5l2.5 2.5L22 13" />
      </svg>
    </span>
  );
}
