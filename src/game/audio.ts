export type AudioBus = {
  unlock: () => void;
  play: (name: Sfx) => void;
  setMuted: (muted: boolean) => void;
  dispose: () => void;
};

export type Sfx = "swing" | "hit" | "hurt" | "skill" | "death" | "win" | "potion" | "level" | "click";

export function createAudio(): AudioBus {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  const drones: OscillatorNode[] = [];

  function ensure() {
    if (typeof window === "undefined") return null;
    if (!ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.32;
      master.connect(ctx.destination);
      const duration = Math.floor(ctx.sampleRate * 0.25);
      noise = ctx.createBuffer(1, duration, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const g = ctx.createGain();
      g.gain.value = 0.035;
      g.connect(master);
      for (const freq of [92, 138]) {
        const osc = ctx.createOscillator();
        osc.type = freq < 100 ? "sine" : "triangle";
        osc.frequency.value = freq;
        osc.connect(g);
        osc.start();
        drones.push(osc);
      }
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }

  function tone(freq: number, dur: number, type: OscillatorType, gain: number, slide = 0) {
    const ac = ensure();
    if (!ac || !master || muted) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ac.currentTime + dur);
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(g);
    g.connect(master);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  }

  function burst(dur: number, gain: number, freq: number) {
    const ac = ensure();
    if (!ac || !master || !noise || muted) return;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start();
    src.stop(ac.currentTime + dur);
  }

  const play = (name: Sfx) => {
    if (name === "swing") {
      burst(0.12, 0.18, 900);
      tone(220, 0.08, "triangle", 0.05, -80);
    } else if (name === "hit") {
      tone(160 + Math.random() * 40, 0.09, "square", 0.06, -70);
      burst(0.08, 0.16, 400);
    } else if (name === "hurt") {
      tone(110, 0.18, "sawtooth", 0.07, -60);
    } else if (name === "skill") {
      tone(340, 0.18, "triangle", 0.07, -160);
      burst(0.16, 0.12, 700);
    } else if (name === "death") {
      tone(200, 0.4, "sine", 0.08, -150);
    } else if (name === "win") {
      tone(523, 0.16, "triangle", 0.06);
      tone(659, 0.18, "triangle", 0.05);
      tone(784, 0.28, "triangle", 0.06);
    } else if (name === "potion") {
      tone(620, 0.12, "sine", 0.05, 180);
    } else if (name === "level") {
      tone(440, 0.1, "triangle", 0.06);
      tone(554, 0.12, "triangle", 0.05);
      tone(659, 0.2, "triangle", 0.06);
    } else if (name === "click") {
      tone(740, 0.05, "square", 0.03);
    }
  };

  return {
    unlock: () => {
      ensure();
    },
    play,
    setMuted: (next) => {
      muted = next;
      if (master && ctx) master.gain.setValueAtTime(next ? 0 : 0.32, ctx.currentTime);
    },
    dispose: () => {
      for (const osc of drones) {
        try {
          osc.stop();
        } catch {
          /* already stopped */
        }
      }
      drones.length = 0;
      void ctx?.close();
      ctx = null;
      master = null;
    },
  };
}
