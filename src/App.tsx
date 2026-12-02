import { Compass, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useProceduralAmbience } from './audio/useProceduralAmbience';
import { PinPreview } from './grimoire/components/PinPreview';
import { ElementGroupChooser } from './grimoire/components/ElementGroupChooser';
import { GrimoireStage } from './grimoire/components/GrimoireStage';
import { TitleScreen } from './components/intro/TitleScreen';
import { useMap } from './context/MapReducer';
import { activeFolkloreData } from './data/activeFolkloreData';
import { buildElementGroupIndex, buildElementGroups, resolveElementGroupsForRecords, type ElementGroup } from './grimoire/elementGroups';
import { useIntroState } from './hooks/useIntroState';
import type { FolklorRecord, RegionId } from './types/folklore';
import type { MapPin } from './types/map-pin';

const AtlasMap = lazy(() => import('./components/AtlasMap').then((module) => ({ default: module.AtlasMap })));

export default function App() {
  const { state, dispatch } = useMap();
  const intro = useIntroState();
  const [activeGroup, setActiveGroup] = useState<ElementGroup | null>(null);
  const [previewGroup, setPreviewGroup] = useState<ElementGroup | null>(null);
  const [pendingGroups, setPendingGroups] = useState<ElementGroup[] | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const [mapReady, setMapReady] = useState(() => !intro.visible);
  const [mapAssetsReady, setMapAssetsReady] = useState(() => !intro.visible);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const previousActiveRegion = useRef<RegionId | null>(null);
  const revealMap = useCallback(() => { setMapReady(true); }, []);
  const onMapAssetsReady = useCallback(() => setMapAssetsReady(true), []);
  const onMapUnavailable = useCallback(() => { setMapUnavailable(true); setMapAssetsReady(true); }, []);
  const groupIndex = useMemo(() => buildElementGroupIndex(buildElementGroups(activeFolkloreData)), []);
  const audio = useProceduralAmbience();
  useEffect(() => { audio.setRegion(state.activeRegion); }, [audio.setRegion, state.activeRegion]);
  useEffect(() => {
    if (intro.visible || !mapReady || activeGroup) return;
    const previousRegion = previousActiveRegion.current;
    previousActiveRegion.current = state.activeRegion;
    const frame = window.requestAnimationFrame(() => {
      if (state.activeRegion) {
        const selectedPin = state.selectedRecordId
          ? document.querySelector<HTMLButtonElement>(`.record-pin[data-record-id="${state.selectedRecordId}"]`)
          : null;
        (selectedPin ?? document.querySelector<HTMLButtonElement>('.record-pin:not([aria-disabled="true"]), .map-fallback__item'))?.focus({ preventScroll: true });
      } else if (previousRegion) {
        document.querySelector<HTMLButtonElement>(`.map-crest[data-region-id="${previousRegion}"], .map-fallback__item[data-region-id="${previousRegion}"]`)?.focus({ preventScroll: true });
      } else {
        document.querySelector<HTMLButtonElement>('.map-crest, .map-fallback__item')?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeGroup, intro.visible, mapReady, state.activeRegion, state.selectedRecordId]);
  const selectRegion = useCallback((region: RegionId) => {
    setPendingGroups(null);
    setPreviewGroup(null);
    dispatch({ type: 'SET_REGION', region });
  }, [dispatch]);
  const selectPin = useCallback((pin: MapPin) => {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const matches = resolveElementGroupsForRecords(pin.records, groupIndex);
    setPendingGroups(null);
    setPreviewGroup(null);
    if (matches.length === 1) setPreviewGroup(matches[0] ?? null);
    else if (matches.length > 1) setPendingGroups(matches);
  }, [groupIndex]);
  const chooseGroup = useCallback((group: ElementGroup) => {
    setPendingGroups(null);
    setPreviewGroup(group);
  }, []);
  const closeGroupChooser = useCallback(() => {
    setPendingGroups(null);
    window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  }, []);
  const continueToStory = useCallback(() => {
    if (!previewGroup) return;
    setActiveGroup(previewGroup);
    setPreviewGroup(null);
  }, [previewGroup]);
  const closeStory = useCallback(() => {
    setActiveGroup(null);
    dispatch({ type: 'CLOSE_RECORD' });
  }, [dispatch]);
  const closePreview = useCallback(() => {
    setPreviewGroup(null);
    window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  }, []);
  const recordStoryOpened = useCallback((record: FolklorRecord) => {
    dispatch({ type: 'OPEN_RECORD', recordId: record.id, region: record.region });
  }, [dispatch]);
  const restoreTriggerFocus = useCallback(() => {
    triggerRef.current?.focus({ preventScroll: true });
  }, []);
  const toggleAudio = async () => {
    if (audio.isPlaying) {
      await audio.stop();
      dispatch({ type: 'SET_AUDIO_ENABLED', enabled: false });
    } else {
      const started = await audio.start();
      dispatch({ type: 'SET_AUDIO_ENABLED', enabled: started });
    }
  };
  const returnToOverview = () => {
    setPendingGroups(null);
    setPreviewGroup(null);
    dispatch({ type: 'RETURN_OVERVIEW' });
  };

  return (
    <div className={`app-shell atlas-fullscreen ${mapReady ? 'is-map-ready' : 'is-intro'}`}>
      <header className="minimal-hud" aria-label="Harita denetimleri">
        <div className="brand-copy"><h1>Tekinsiz Harita</h1></div>
        <button className={`sound-toggle compact ${audio.isPlaying ? 'is-playing' : ''}`} onClick={() => void toggleAudio()} aria-label={audio.isPlaying ? 'Ambiyansı kapat' : 'Ambiyansı aç'} title={audio.isPlaying ? 'Ambiyansı kapat' : 'Ambiyansı aç'}>
          {audio.isPlaying ? <Volume2 size={17} /> : <VolumeX size={17} />}
          <span>{audio.isPlaying ? 'Açık' : 'Sessiz'}</span>
        </button>
      </header>

      <main className="atlas-layout" aria-label="Etkileşimli Anadolu haritası">
        <section className="map-column">
          <div className={`map-canvas-wrap ${mapReady && intro.visible ? 'is-revealing' : ''}`}>
            <Suspense fallback={<div className="map-loading" role="status">Harita hazırlanıyor…</div>}>
              <AtlasMap
                records={activeFolkloreData}
                activeRegion={state.activeRegion}
                selectedRecordId={state.selectedRecordId}
                motifFilter={state.motifFilter}
                enabled={mapReady}
                introReveal={mapReady && intro.visible}
                onReady={onMapAssetsReady}
                onMapUnavailable={onMapUnavailable}
                onSelectRegion={selectRegion}
                onSelectPin={selectPin}
              />
            </Suspense>
            <div className="map-coordinate">39°00′ N <i /> 35°00′ E</div>
            <div className="map-compass" aria-label="Kuzey yönü"><span>N</span><i>✦</i><b>S</b></div>
            {(state.activeRegion || state.selectedRecordId) && (
              <button className="overview-button" onClick={returnToOverview}>
                <Compass size={14} /> Tüm Anadolu’ya Dön
              </button>
            )}
          </div>
        </section>
      </main>

      {pendingGroups && <ElementGroupChooser groups={pendingGroups} onChoose={chooseGroup} onClose={closeGroupChooser} />}
      {previewGroup && <PinPreview group={previewGroup} onClose={closePreview} onContinue={continueToStory} />}
      <AnimatePresence onExitComplete={restoreTriggerFocus}>
        {activeGroup && <GrimoireStage
          activeMotif={state.motifFilter}
          group={activeGroup}
          onClose={closeStory}
          onSelectMotif={(motif) => dispatch({ type: 'SET_MOTIF_FILTER', motif })}
          onStoryChange={recordStoryOpened}
        />}
      </AnimatePresence>
      {intro.visible && <TitleScreen ready={mapAssetsReady} mapUnavailable={mapUnavailable} onReveal={revealMap} onComplete={intro.complete} />}
    </div>
  );
}
