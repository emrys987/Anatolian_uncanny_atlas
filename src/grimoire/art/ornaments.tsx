import type { SVGProps } from 'react';

interface OrnamentProps extends SVGProps<SVGSVGElement> {
  variant?: 'corner' | 'folio' | 'seal';
}

export function ManuscriptOrnament({ variant = 'corner', ...props }: OrnamentProps) {
  if (variant === 'folio') {
    return (
      <svg aria-hidden="true" fill="none" viewBox="0 0 88 18" {...props}>
        <path d="M2 9h28m28 0h28" stroke="currentColor" strokeWidth=".8" />
        <path d="m36 9 8-6 8 6-8 6-8-6Z" stroke="currentColor" strokeWidth=".8" />
        <circle cx="44" cy="9" r="1.4" fill="currentColor" />
      </svg>
    );
  }

  if (variant === 'seal') {
    return (
      <svg aria-hidden="true" fill="none" viewBox="0 0 56 56" {...props}>
        <circle cx="28" cy="28" r="20" stroke="currentColor" strokeWidth=".8" />
        <circle cx="28" cy="28" r="15" stroke="currentColor" strokeDasharray="1.5 2.5" strokeWidth=".7" />
        <path d="M28 13c2 8 5 12 13 15-8 2-11 5-13 15-2-10-5-13-13-15 8-3 11-7 13-15Z" stroke="currentColor" strokeWidth=".8" />
        <circle cx="28" cy="28" r="2" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" fill="none" viewBox="0 0 92 92" {...props}>
      <path d="M5 87c0-38 15-66 54-82M5 87c21-5 37-3 52 0M5 87c-1-18 1-33 6-47" stroke="currentColor" strokeWidth=".9" />
      <path d="M17 62c8-11 18-14 27-11-3 10-10 16-24 19m13-33c9-4 17-3 24 3-6 7-13 9-23 6m-16 33c5-5 12-7 21-5-3 8-9 12-17 13" stroke="currentColor" strokeWidth=".8" />
      <circle cx="58" cy="8" r="2" stroke="currentColor" strokeWidth=".8" />
      <circle cx="7" cy="40" r="1.5" fill="currentColor" />
    </svg>
  );
}
