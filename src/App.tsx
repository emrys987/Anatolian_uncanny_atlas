import { Compass, Volume2, VolumeX } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useProceduralAmbience } from './audio/useProceduralAmbience';
import { Grimoire } from './components/Grimoire';
import { TitleScreen } from './components/intro/TitleScreen';
import { useMap } from './context/MapReducer';
import { folkloreData } from './data/folkloreData';
import { useIntroState } from './hooks/useIntroState';
import type { RegionId } from './types/folklore';

const AtlasMap = lazy(() => import('./components/AtlasMap').then((module) => ({ default: module.AtlasMap })));

export default function App() {
  const { state, dispatch } = useMap();
  const intro = useIntroState();
  const [mapReady, setMapReady] = useState(() => !intro.visible);
  const [mapHasRevealed, setMapHasRevealed] = useState(() => !intro.visible);
  const revealMap = useCallback(() => { setMapReady(true); setMapHasRevealed(true); }, []);
  const audio = useProceduralAmbience();
  useEffect(() => { audio.setRegion(state.activeRegion); }, [audio.setRegion, state.activeRegion]);
  useEffect(() => {
    if (intro.visible || !mapReady) return;
    const frame = window.requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.map-crest')?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [intro.visible, mapReady]);
  const selectedRecord = state.selectedRecordId
    ? folkloreData.find((record) => record.id === state.selectedRecordId)
    : undefined;
  const toggleAudio = async () => {
    if (audio.isPlaying) {
      await audio.stop();
      dispatch({ type: 'SET_AUDIO_ENABLED', enabled: false });
    } else {
      const started = await audio.start();
      dispatch({ type: 'SET_AUDIO_ENABLED', enabled: started });
    }
  };
  const returnToOverview = () => dispatch({ type: 'RETURN_OVERVIEW' });

  return (
    <div className={`app-shell atlas-fullscreen ${mapReady ? 'is-map-ready' : 'is-intro'} ${mapHasRevealed ? 'has-map-revealed' : ''}`}>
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
                records={folkloreData}
                activeRegion={state.activeRegion}
                selectedRecordId={state.selectedRecordId}
                motifFilter={state.motifFilter}
                discoveredIds={state.discoveredIds}
                enabled={mapReady}
                introReveal={mapReady && intro.visible}
                onSelectRegion={(region: RegionId) => dispatch({ type: 'SET_REGION', region })}
                onSelectRecord={(record) => dispatch({ type: 'OPEN_RECORD', recordId: record.id, region: record.region })}
              />
            </Suspense>
            <div className="map-mist" aria-hidden="true" />
            <div className="map-mist map-mist-layer-two" aria-hidden="true" />
            <div className="map-mist map-mist-layer-three" aria-hidden="true" />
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

      {selectedRecord && <Grimoire
        key={selectedRecord.id}
        record={selectedRecord}
        folioNumber={folkloreData.findIndex((record) => record.id === selectedRecord.id) + 1}
        records={folkloreData}
        motifFilter={state.motifFilter}
        favorite={state.favoriteIds.includes(selectedRecord.id)}
        onClose={() => dispatch({ type: 'CLOSE_RECORD' })}
        onToggleFavorite={() => dispatch({ type: 'TOGGLE_FAVORITE', recordId: selectedRecord.id })}
        onSelectRecord={(record) => dispatch({ type: 'OPEN_RECORD', recordId: record.id, region: record.region })}
        onSelectMotif={(motif) => dispatch({ type: 'SET_MOTIF_FILTER', motif })}
      />}
      {intro.visible && <TitleScreen onReveal={revealMap} onComplete={intro.complete} />}
    </div>
  );
}
