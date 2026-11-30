import { useCallback, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ManuscriptOrnament } from './art/ornaments';
import { regions } from '../../data/regions';
import type { RegionId } from '../../types/folklore';
import { ElementPin } from './components/ElementPin';
import { GrimoireStage } from './components/GrimoireStage';
import { RegionTray } from './components/RegionTray';
import { prototypeGroupsByRegion, type ElementGroup } from './elementGroups';

export function GrimoirePrototypeApp() {
  const [selectedRegion, setSelectedRegion] = useState<RegionId>('marmara-trakya');
  const [activeGroup, setActiveGroup] = useState<ElementGroup | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const currentRegion = regions.find((region) => region.id === selectedRegion);
  const currentGroups = prototypeGroupsByRegion[selectedRegion];

  const handleOpen = useCallback((group: ElementGroup, trigger: HTMLButtonElement) => {
    triggerRef.current = trigger;
    setActiveGroup(group);
  }, []);

  const handleClose = useCallback(() => setActiveGroup(null), []);

  const restoreTriggerFocus = useCallback(() => {
    if (triggerRef.current?.isConnected) triggerRef.current.focus({ preventScroll: true });
  }, []);

  if (!currentRegion) return null;

  return (
    <div className="grimoire-prototype">
      <div aria-hidden="true" className="grimoire-prototype__grain" />
      <header className="prototype-header">
        <div className="prototype-header__wordmark">
          <span className="prototype-header__seal"><ManuscriptOrnament variant="seal" /></span>
          <span>ANADOLU’NUN TEKİNSİZ HARİTASI</span>
        </div>
        <div className="prototype-header__title-row">
          <div>
            <p className="prototype-header__eyebrow">Kayıt defteri · Faz 05</p>
            <h1>Grimoire</h1>
          </div>
          <p className="prototype-header__description">
            Yedi bölgenin anlatıları; kendi yeri, sözü ve kaynağıyla.
          </p>
        </div>
      </header>

      <RegionTray selectedRegion={selectedRegion} onSelect={setSelectedRegion} />

      <main className="region-archive" id="region-archive">
        <div className="region-archive__heading">
          <div>
            <p className="region-archive__eyebrow">Bölge kayıtları</p>
            <h2>{currentRegion.name}</h2>
            <p className="region-archive__subtitle">{currentRegion.subtitle}</p>
          </div>
          <div className="region-archive__count" aria-live="polite">
            <span>{currentGroups.length.toString().padStart(2, '0')}</span>
            <span>öge</span>
          </div>
        </div>

        {currentGroups.length > 0 ? (
          <ul className="element-pin-list" aria-label={`${currentRegion.name} ögeleri`}>
            {currentGroups.map((group) => (
              <li key={`${group.region}:${group.elementId}`}>
                <ElementPin group={group} onOpen={(trigger) => handleOpen(group, trigger)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="region-archive__empty">Bu bölgede henüz kayıt bulunmuyor.</p>
        )}
      </main>

      <footer className="prototype-footer">
        <span>Kaynak derlemesi · 71 kayıt</span>
        <span aria-hidden="true" className="prototype-footer__rule" />
        <span>Her kayıt kendi izini taşır</span>
      </footer>

      <AnimatePresence mode="wait" onExitComplete={restoreTriggerFocus}>
        {activeGroup ? (
          <GrimoireStage group={activeGroup} key={`${activeGroup.region}:${activeGroup.elementId}`} onClose={handleClose} />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
