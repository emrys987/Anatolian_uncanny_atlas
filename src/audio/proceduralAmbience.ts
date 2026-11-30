interface SoundGraph {
  context: AudioContext;
  master: GainNode;
  lowPass: BiquadFilterNode;
  upperDrone: OscillatorNode;
  sources: AudioScheduledSourceNode[];
}

export class ProceduralAmbience {
  private graph: SoundGraph | null = null;
  private stopTimer: number | null = null;
  private region: string | null = null;

  async start(): Promise<boolean> {
    if (this.graph) {
      await this.graph.context.resume();
      return true;
    }
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) return false;

    try {
      const context = new AudioContextConstructor();
      const master = context.createGain();
      const lowPass = context.createBiquadFilter();
      const lowDrone = context.createOscillator();
      const upperDrone = context.createOscillator();
      const slowLfo = context.createOscillator();
      const lfoDepth = context.createGain();
      const noiseFilter = context.createBiquadFilter();
      const noiseGain = context.createGain();
      const noise = context.createBufferSource();
      const noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const noiseChannel = noiseBuffer.getChannelData(0);
      for (let index = 0; index < noiseChannel.length; index += 1) {
        noiseChannel[index] = (Math.random() * 2 - 1) * 0.22;
      }

      lowPass.type = 'lowpass';
      lowPass.frequency.value = 280;
      lowPass.Q.value = 0.35;
      master.gain.setValueAtTime(0, context.currentTime);
      master.gain.linearRampToValueAtTime(0.22, context.currentTime + 1.4);
      lowDrone.type = 'sine';
      lowDrone.frequency.value = 54.5;
      upperDrone.type = 'sine';
      upperDrone.frequency.value = 82;
      slowLfo.frequency.value = 0.07;
      lfoDepth.gain.value = 4;
      noiseBuffer && (noise.buffer = noiseBuffer);
      noise.loop = true;
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.value = 390;
      noiseGain.gain.value = 0.025;

      lowDrone.connect(lowPass);
      upperDrone.connect(lowPass);
      slowLfo.connect(lfoDepth);
      lfoDepth.connect(upperDrone.frequency);
      lowPass.connect(master);
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(master);
      master.connect(context.destination);

      const sources: AudioScheduledSourceNode[] = [lowDrone, upperDrone, slowLfo, noise];
      sources.forEach((source) => source.start());
      await context.resume();
      this.graph = { context, master, lowPass, upperDrone, sources };
      this.applyRegionTone();
      return true;
    } catch {
      return false;
    }
  }

  setRegion(region: string | null): void {
    this.region = region;
    this.applyRegionTone();
  }

  private applyRegionTone(): void {
    const graph = this.graph;
    if (!graph) return;
    const tones: Record<string, { frequency: number; filter: number }> = {
      'marmara-trakya': { frequency: 82, filter: 390 },
      ege: { frequency: 73.4, filter: 360 },
      akdeniz: { frequency: 87.3, filter: 420 },
      'ic-anadolu': { frequency: 65.4, filter: 320 },
      karadeniz: { frequency: 98, filter: 450 },
      'dogu-anadolu': { frequency: 58.3, filter: 300 },
      'guneydogu-anadolu': { frequency: 69.3, filter: 340 },
    };
    const tone = this.region ? tones[this.region] : undefined;
    const now = graph.context.currentTime;
    graph.upperDrone.frequency.setTargetAtTime(tone?.frequency ?? 82, now, 1.2);
    graph.lowPass.frequency.setTargetAtTime(tone?.filter ?? 280, now, 1.4);
  }

  async stop(): Promise<void> {
    const graph = this.graph;
    if (!graph) return;
    this.graph = null;
    if (this.stopTimer !== null) window.clearTimeout(this.stopTimer);
    graph.master.gain.cancelScheduledValues(graph.context.currentTime);
    graph.master.gain.setTargetAtTime(0, graph.context.currentTime, 0.16);
    this.stopTimer = window.setTimeout(() => {
      graph.sources.forEach((source) => { try { source.stop(); } catch { /* Already stopped during cleanup. */ } });
      void graph.context.close();
      this.stopTimer = null;
    }, 700);
  }
}
