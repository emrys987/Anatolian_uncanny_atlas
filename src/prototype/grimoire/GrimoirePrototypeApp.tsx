import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { folkloreData } from '../../data/folkloreData';
import { ElementGroupChooser } from '../../grimoire/components/ElementGroupChooser';
import { buildElementGroupIndex, prototypeElementGroups, resolveElementGroupsForRecords, type ElementGroup } from '../../grimoire/elementGroups';
import type { FolklorRecord, RegionId } from '../../types/folklore';
import type { MapPin } from '../../types/map-pin';
import { GrimoireStage } from '../../grimoire/components/GrimoireStage';

const AtlasMap = lazy(() => import('../../components/AtlasMap').then((module) => ({ default: module.AtlasMap })));

export function GrimoirePrototypeApp() {
  const [activeRegion, setActiveRegion] = useState<RegionId | null>(null);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<ElementGroup | null>(null);
  const [pendingGroups, setPendingGroups] = useState<ElementGroup[] | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const previousActiveRegion = useRef<RegionId | null>(null);
  const groupIndex = useMemo(() => buildElementGroupIndex(prototypeElementGroups), []);
  const onReady = useCallback(() => undefined, []);
  const onSelectPin = useCallback((pin: MapPin) => {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const groups = resolveElementGroupsForRecords(pin.records, groupIndex);
    if (groups.length === 1) setActiveGroup(groups[0] ?? null);
    else if (groups.length > 1) setPendingGroups(groups);
  }, [groupIndex]);
  const onChooseGroup = useCallback((group: ElementGroup) => {
    setPendingGroups(null);
    setActiveGroup(group);
  }, []);
  const closeChooser = useCallback(() => {
    setPendingGroups(null);
    window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  }, []);
  const closeStory = useCallback(() => {
    setActiveGroup(null);
    setSelectedRecordId(null);
  }, []);
  const onStoryChange = useCallback((record: FolklorRecord) => setSelectedRecordId(record.id), []);
  useEffect(() => {
    if (activeGroup) return;
    const previousRegion = previousActiveRegion.current;
    previousActiveRegion.current = activeRegion;
    const frame = window.requestAnimationFrame(() => {
      if (activeRegion) {
        const selectedPin = selectedRecordId
          ? document.querySelector<HTMLButtonElement>(`.record-pin[data-record-id="${selectedRecordId}"]`)
          : null;
        (selectedPin ?? document.querySelector<HTMLButtonElement>('.record-pin:not([aria-disabled="true"]), .map-fallback__item'))?.focus({ preventScroll: true });
      } else if (previousRegion) {
        document.querySelector<HTMLButtonElement>(`.map-crest[data-region-id="${previousRegion}"], .map-fallback__item[data-region-id="${previousRegion}"]`)?.focus({ preventScroll: true });
      } else {
        document.querySelector<HTMLButtonElement>('.map-crest, .map-fallback__item')?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeGroup, activeRegion, selectedRecordId]);
  const restoreTriggerFocus = useCallback(() => {
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="app-shell atlas-fullscreen grimoire-prototype grimoire-prototype--map">
      <main className="atlas-layout" aria-label="Etkileşimli Anadolu haritası">
        <section className="map-column">
          <div className="map-canvas-wrap">
            <Suspense fallback={<div className="map-loading" role="status">Harita hazırlanıyor…</div>}>
              <AtlasMap
                records={folkloreData}
                activeRegion={activeRegion}
                selectedRecordId={selectedRecordId}
                motifFilter={null}
                enabled
                introReveal={false}
                onReady={onReady}
                onSelectRegion={setActiveRegion}
                onSelectPin={onSelectPin}
              />
            </Suspense>
            <div className="map-coordinate">39°00′ N <i /> 35°00′ E</div>
            <div className="map-compass" aria-label="Kuzey yönü"><span>N</span><i>✦</i><b>S</b></div>
            {activeRegion && <button className="overview-button" onClick={() => { setSelectedRecordId(null); setActiveRegion(null); }} type="button">Tüm Anadolu’ya dön</button>}
          </div>
        </section>
      </main>
      {pendingGroups && <ElementGroupChooser groups={pendingGroups} onChoose={onChooseGroup} onClose={closeChooser} />}
      <AnimatePresence onExitComplete={restoreTriggerFocus}>
        {activeGroup ? <GrimoireStage group={activeGroup} onClose={closeStory} onStoryChange={onStoryChange} /> : null}
      </AnimatePresence>
    </div>
  );
}
