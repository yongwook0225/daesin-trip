import type { AmbienceId } from '../data/types';

/* ------------------------------------------------------------------ */
/* 현지 시간                                                            */
/* ------------------------------------------------------------------ */

export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface LocalTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n: number) => String(n).padStart(2, '0');

/** 사용자의 기기 시간대와 무관하게 UTC 오프셋만으로 현지 시각을 구한다. */
export function getLocalTime(nowMs: number, utcOffset: number): LocalTime {
  const shifted = new Date(nowMs + utcOffset * 3_600_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    weekday: WEEKDAYS[shifted.getUTCDay()],
  };
}

export function getSkyPhase(hour: number): SkyPhase {
  if (hour >= 5 && hour < 7) return 'dawn';
  if (hour >= 7 && hour < 17) return 'day';
  if (hour >= 17 && hour < 19) return 'dusk';
  return 'night';
}

export const SKY_LABEL: Record<SkyPhase, string> = {
  dawn: '새벽노을',
  day: '낮',
  dusk: '노을',
  night: '밤',
};

export function formatClock(nowMs: number, utcOffset: number): string {
  const t = getLocalTime(nowMs, utcOffset);
  return `${pad(t.hour)}:${pad(t.minute)}`;
}

export function formatDate(nowMs: number, utcOffset: number): string {
  const t = getLocalTime(nowMs, utcOffset);
  return `${t.year}.${pad(t.month)}.${pad(t.day)}`;
}

export function offsetLabel(utcOffset: number, homeOffset: number): string {
  const diff = utcOffset - homeOffset;
  if (diff === 0) return '시차 없음';
  return `한국보다 ${Math.abs(diff)}시간 ${diff < 0 ? '느림' : '빠름'}`;
}

/** hours를 벗어나면 현지 가게는 닫혀 있다. */
export function isOpenNow(hours: [number, number] | undefined, hour: number): boolean {
  if (!hours) return true;
  return hour >= hours[0] && hour < hours[1];
}

/* ------------------------------------------------------------------ */
/* 앰비언트 사운드: 음원 파일 없이 Web Audio로 합성한다                       */
/* ------------------------------------------------------------------ */

export type SfxId = 'step' | 'chime' | 'stamp' | 'print' | 'coin';

type NoiseColor = 'white' | 'pink' | 'brown';

/** 밤에는 바깥 공간의 소리를 밤거리로 바꾼다. */
export function ambienceFor(base: AmbienceId, phase: SkyPhase): AmbienceId {
  if (phase === 'night' && (base === 'street' || base === 'park' || base === 'temple')) return 'night';
  return base;
}

export const AMBIENCE_LABEL: Record<AmbienceId, string> = {
  airport: '공항 로비',
  cabin: '기내',
  train: '전철 안',
  walk: '걷는 소리',
  road: '차 안',
  boat: '배 위',
  market: '시장',
  street: '거리',
  cafe: '카페',
  temple: '경내',
  park: '공원',
  night: '밤거리',
};

/** 하나의 앰비언스를 이루는 소스와 타이머 묶음 */
class Layer {
  readonly out: GainNode;
  private sources: AudioScheduledSourceNode[] = [];
  private timers = new Set<number>();
  private stopped = false;

  constructor(
    private ctx: AudioContext,
    destination: AudioNode,
    private noise: Record<NoiseColor, AudioBuffer>,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(destination);
  }

  /** 필터를 거친 노이즈를 계속 깔아 둔다. sway를 주면 음량이 천천히 출렁인다. */
  bed(color: NoiseColor, filter: BiquadFilterType, freq: number, gain: number, q = 0.7, sway?: [number, number]) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise[color];
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.out);
    src.start(0, Math.random() * 3);
    this.sources.push(src);
    if (sway) this.lfo(g.gain, sway[0], gain * sway[1]);
  }

  drone(freq: number, gain: number, type: OscillatorType = 'sine') {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    osc.connect(g).connect(this.out);
    osc.start();
    this.sources.push(osc);
  }

  private lfo(param: AudioParam, hz: number, depth: number) {
    const osc = this.ctx.createOscillator();
    osc.frequency.value = hz;
    const g = this.ctx.createGain();
    g.gain.value = depth;
    osc.connect(g).connect(param);
    osc.start();
    this.sources.push(osc);
  }

  tone(freq: number, delay: number, dur: number, gain: number, type: OscillatorType = 'sine') {
    playTone(this.ctx, this.out, freq, delay, dur, gain, type);
  }

  hit(color: NoiseColor, freq: number, delay: number, dur: number, gain: number, q = 1) {
    playHit(this.ctx, this.out, this.noise[color], freq, delay, dur, gain, q);
  }

  /** min~max초 사이의 불규칙한 간격으로 반복한다. */
  every(min: number, max: number, fn: () => void) {
    const schedule = () => {
      if (this.stopped) return;
      const id = window.setTimeout(
        () => {
          this.timers.delete(id);
          if (this.stopped) return;
          fn();
          schedule();
        },
        (min + Math.random() * (max - min)) * 1000,
      );
      this.timers.add(id);
    };
    schedule();
  }

  fadeIn(sec: number) {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(0, t);
    this.out.gain.linearRampToValueAtTime(1, t + sec);
  }

  fadeOutAndStop(sec: number) {
    if (this.stopped) return;
    this.stopped = true;
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers.clear();
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + sec);
    this.sources.forEach((s) => s.stop(t + sec + 0.05));
    window.setTimeout(() => this.out.disconnect(), (sec + 0.3) * 1000);
  }
}

function playTone(
  ctx: AudioContext,
  out: AudioNode,
  freq: number,
  delay: number,
  dur: number,
  gain: number,
  type: OscillatorType,
) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function playHit(
  ctx: AudioContext,
  out: AudioNode,
  buffer: AudioBuffer,
  freq: number,
  delay: number,
  dur: number,
  gain: number,
  q: number,
) {
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 2);
  src.stop(t + dur + 0.05);
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** 사람들의 웅성거림: 목소리 대역의 노이즈 세 겹이 서로 다른 속도로 출렁인다. */
function murmur(l: Layer, gain: number) {
  l.bed('pink', 'bandpass', 420, gain, 1.4, [0.31, 0.45]);
  l.bed('pink', 'bandpass', 780, gain * 0.7, 2, [0.47, 0.5]);
  l.bed('pink', 'bandpass', 1500, gain * 0.28, 2.2, [0.73, 0.55]);
}

const RECIPES: Record<AmbienceId, (l: Layer) => void> = {
  airport(l) {
    l.bed('brown', 'lowpass', 260, 0.35);
    murmur(l, 0.22);
    l.every(11, 20, () => {
      [523.25, 659.25, 783.99].forEach((f, i) => l.tone(f, i * 0.32, 1.6, 0.045));
    });
    l.every(3, 7, () => {
      for (let i = 0; i < 9; i++) l.hit('brown', 520, i * 0.07, 0.05, 0.16, 2);
    });
  },
  cabin(l) {
    l.bed('brown', 'lowpass', 420, 0.75, 0.5, [0.07, 0.12]);
    l.bed('pink', 'bandpass', 1100, 0.07, 0.6);
    l.drone(84, 0.05);
    l.drone(126.5, 0.022);
    l.every(16, 30, () => {
      l.tone(987.77, 0, 1.2, 0.04);
      l.tone(783.99, 0.35, 1.5, 0.04);
    });
  },
  train(l) {
    l.bed('brown', 'lowpass', 340, 0.6, 0.7, [0.18, 0.2]);
    l.bed('pink', 'bandpass', 900, 0.05, 1);
    l.every(0.95, 1.05, () => {
      l.hit('brown', 210, 0, 0.09, 0.9, 2);
      l.hit('brown', 240, 0.15, 0.09, 0.7, 2);
    });
    l.every(14, 24, () => {
      l.tone(659.25, 0, 0.7, 0.035, 'triangle');
      l.tone(880, 0.22, 0.9, 0.035, 'triangle');
    });
  },
  walk(l) {
    l.bed('pink', 'lowpass', 600, 0.1, 0.7, [0.09, 0.4]);
    murmur(l, 0.07);
    l.every(0.5, 0.56, () => l.hit('brown', rand(260, 340), 0, 0.08, 0.75, 1.6));
  },
  road(l) {
    l.bed('brown', 'lowpass', 280, 0.7, 0.7, [0.12, 0.25]);
    l.drone(72, 0.05, 'triangle');
    l.every(5, 11, () => l.hit('pink', 700, 0, 1.4, 0.12, 0.8));
    l.every(12, 22, () => l.tone(415, 0, 0.18, 0.02, 'square'));
  },
  boat(l) {
    l.bed('pink', 'lowpass', 700, 0.28, 0.8, [0.22, 0.6]);
    l.bed('brown', 'lowpass', 180, 0.5);
    l.drone(58, 0.07, 'triangle');
    l.every(1.6, 3.2, () => l.hit('pink', rand(500, 900), 0, 0.7, 0.14, 0.7));
  },
  market(l) {
    murmur(l, 0.36);
    l.bed('white', 'highpass', 4200, 0.012, 0.7, [0.4, 0.7]);
    l.every(0.9, 2.6, () => l.tone(rand(1500, 2600), 0, 0.12, 0.018, 'triangle'));
    l.every(2.5, 6, () => l.hit('white', 3200, 0, 0.5, 0.05, 0.8));
  },
  street(l) {
    murmur(l, 0.26);
    l.bed('brown', 'lowpass', 220, 0.45, 0.7, [0.08, 0.4]);
    l.every(6, 13, () => l.hit('pink', 520, 0, 2.2, 0.12, 0.6));
    l.every(9, 16, () => {
      for (let i = 0; i < 6; i++) l.tone(1046.5, i * 0.16, 0.09, 0.012, 'square');
    });
  },
  cafe(l) {
    murmur(l, 0.17);
    const scale = [261.63, 311.13, 349.23, 392, 466.16, 523.25];
    l.every(0.7, 1.9, () => {
      const root = scale[Math.floor(Math.random() * scale.length)];
      l.tone(root, 0, 1.9, 0.03, 'triangle');
      if (Math.random() > 0.6) l.tone(root * 1.5, 0.04, 1.6, 0.016, 'triangle');
    });
    l.every(3, 8, () => l.tone(rand(2300, 3400), 0, 0.22, 0.014));
  },
  temple(l) {
    l.bed('pink', 'lowpass', 520, 0.14, 0.7, [0.06, 0.6]);
    murmur(l, 0.05);
    l.every(9, 17, () => {
      [196, 392.6, 588.2, 823].forEach((f, i) => l.tone(f, 0, 5.5 - i, 0.06 / (i + 1)));
    });
    l.every(2.5, 6, () => l.tone(rand(2600, 3600), 0, 0.14, 0.012));
  },
  park(l) {
    l.bed('pink', 'lowpass', 800, 0.13, 0.7, [0.08, 0.6]);
    l.bed('brown', 'lowpass', 160, 0.25);
    l.every(1.2, 3.8, () => {
      const base = rand(2200, 3400);
      const notes = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < notes; i++) l.tone(base * (1 + i * 0.06), i * 0.11, 0.09, 0.02);
    });
  },
  night(l) {
    l.bed('brown', 'lowpass', 190, 0.5, 0.7, [0.05, 0.35]);
    murmur(l, 0.06);
    l.every(0.6, 1.3, () => {
      for (let i = 0; i < 4; i++) l.tone(4150, i * 0.055, 0.04, 0.009);
    });
    l.every(10, 19, () => l.hit('pink', 420, 0, 3, 0.09, 0.6));
  },
};

class AmbiencePlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: Record<NoiseColor, AudioBuffer> | null = null;
  private layer: Layer | null = null;
  private playing: AmbienceId | null = null;
  private wanted: AmbienceId = 'airport';
  private enabled = false;
  private volume = 0.6;

  setScene(scene: AmbienceId) {
    this.wanted = scene;
    this.sync();
  }

  setVolume(volume: number) {
    this.volume = volume;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
    }
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.sync();
  }

  /** 브라우저는 사용자 조작 전의 소리를 막는다. 첫 클릭 때 다시 호출한다. */
  resume() {
    if (this.enabled && this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  sfx(id: SfxId) {
    if (!this.enabled || !this.ensure()) return;
    const ctx = this.ctx!;
    const out = this.master!;
    const noise = this.noise!;
    if (id === 'chime') {
      playTone(ctx, out, 987.77, 0, 1.2, 0.12, 'sine');
      playTone(ctx, out, 783.99, 0.36, 1.6, 0.12, 'sine');
    } else if (id === 'stamp') {
      playHit(ctx, out, noise.brown, 130, 0, 0.22, 3, 0.9);
      playHit(ctx, out, noise.white, 1800, 0, 0.05, 0.25, 0.8);
    } else if (id === 'step') {
      playHit(ctx, out, noise.brown, 240, 0, 0.07, 0.8, 1);
    } else if (id === 'print') {
      for (let i = 0; i < 12; i++) playHit(ctx, out, noise.white, 2600, i * 0.055, 0.035, 0.16, 2.5);
    } else {
      playTone(ctx, out, 1318.5, 0, 0.16, 0.07, 'triangle');
      playTone(ctx, out, 1760, 0.08, 0.4, 0.07, 'triangle');
    }
  }

  private ensure(): boolean {
    if (this.ctx) return true;
    if (typeof window === 'undefined' || !window.AudioContext) return false;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const limiter = ctx.createDynamicsCompressor();
    this.master.connect(limiter).connect(ctx.destination);
    this.noise = {
      white: makeNoise(ctx, 'white'),
      pink: makeNoise(ctx, 'pink'),
      brown: makeNoise(ctx, 'brown'),
    };
    return true;
  }

  private sync() {
    if (!this.enabled) {
      this.layer?.fadeOutAndStop(0.4);
      this.layer = null;
      this.playing = null;
      return;
    }
    if (!this.ensure()) return;
    this.resume();
    if (this.playing === this.wanted) return;
    this.layer?.fadeOutAndStop(1.2);
    const layer = new Layer(this.ctx!, this.master!, this.noise!);
    RECIPES[this.wanted](layer);
    layer.fadeIn(1.2);
    this.layer = layer;
    this.playing = this.wanted;
  }
}

function makeNoise(ctx: AudioContext, color: NoiseColor): AudioBuffer {
  const length = ctx.sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (color === 'white') {
      data[i] = white;
    } else if (color === 'brown') {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.2;
    }
  }
  return buffer;
}

export const ambience = new AmbiencePlayer();
