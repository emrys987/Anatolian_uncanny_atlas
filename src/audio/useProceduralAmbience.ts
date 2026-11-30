import { useCallback, useEffect, useRef, useState } from 'react';
import { ProceduralAmbience } from './proceduralAmbience';

export function useProceduralAmbience() {
  const engine = useRef(new ProceduralAmbience());
  const [isPlaying, setIsPlaying] = useState(false);

  const start = useCallback(async () => {
    const started = await engine.current.start();
    setIsPlaying(started);
    return started;
  }, []);

  const stop = useCallback(async () => {
    await engine.current.stop();
    setIsPlaying(false);
  }, []);

  const setRegion = useCallback((region: string | null) => {
    engine.current.setRegion(region);
  }, []);

  useEffect(() => () => { void engine.current.stop(); }, []);

  return { isPlaying, start, stop, setRegion };
}
