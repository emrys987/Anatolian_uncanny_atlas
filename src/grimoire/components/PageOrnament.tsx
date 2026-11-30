import { ManuscriptOrnament } from '../art/ornaments';

export function PageOrnament() {
  return (
    <div aria-hidden="true" className="page-ornament">
      <ManuscriptOrnament className="page-ornament__corner page-ornament__corner--top-left" />
      <ManuscriptOrnament className="page-ornament__corner page-ornament__corner--top-right" />
      <ManuscriptOrnament className="page-ornament__corner page-ornament__corner--bottom-left" />
      <ManuscriptOrnament className="page-ornament__corner page-ornament__corner--bottom-right" />
      <ManuscriptOrnament className="page-ornament__folio" variant="folio" />
    </div>
  );
}
