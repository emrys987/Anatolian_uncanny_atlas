import { useCallback, useState } from 'react';

export function shouldShowIntro(_search = '', _seen = false, _reducedMotion = false): boolean {
  return true;
}

export function useIntroState() {
  const [visible, setVisible] = useState(true);
  const complete = useCallback(() => setVisible(false), []);
  return { visible, complete };
}
