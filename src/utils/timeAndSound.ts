import { SOUNDSCAPES, type NoiseColor, type SoundKit } from './soundscapes';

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
/* 배경 소리: 음원 파일 없이 Web Audio로 합성한다. 악보는 soundscapes.ts에 있다. */
/* ------------------------------------------------------------------ */

export type SfxId = 'step' | 'chime' | 'stamp' | 'print' | 'coin';

type NoiseBank = Record<NoiseColor, AudioBuffer>;

/** 한 장소의 소리를 이루는 소스와 타이머 묶음 */
class Layer implements SoundKit {
  private readonly out: GainNode;
  private sources: AudioScheduledSourceNode[] = [];
  private tails: AudioNode[] = [];
  private timers = new Set<number>();
  private stopped = false;

  constructor(
    private ctx: AudioContext,
    private destination: AudioNode,
    private noise: NoiseBank,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(destination);
  }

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

  tone(freq: number, delay: number, dur: number, gain: number, type: OscillatorType = 'sine', bendTo?: number) {
    playTone(this.ctx, this.out, freq, delay, dur, gain, type, bendTo);
  }

  voice(freq: number, delay: number, dur: number, gain: number, formant: number, bendTo?: number) {
    const mouth = this.ctx.createGain();
    for (const [ratio, level] of [
      [1, 1],
      [2.3, 0.5],
    ]) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = formant * ratio;
      f.Q.value = 4;
      const g = this.ctx.createGain();
      g.gain.value = level * 2;
      mouth.connect(f).connect(g).connect(this.out);
    }
    playTone(this.ctx, mouth, freq, delay, dur, gain, 'sawtooth', bendTo);
  }

  hit(color: NoiseColor, freq: number, delay: number, dur: number, gain: number, q = 1) {
    playHit(this.ctx, this.out, this.noise[color], freq, delay, dur, gain, q);
  }

  swell(color: NoiseColor, freq: number, delay: number, dur: number, gain: number, q = 1) {
    playHit(this.ctx, this.out, this.noise[color], freq, delay, dur, gain, q, 0.4);
  }

  every(min: number, max: number, fn: () => void) {
    const schedule = (sec: number) => {
      if (this.stopped) return;
      const id = window.setTimeout(() => {
        this.timers.delete(id);
        if (this.stopped) return;
        // 멈춘 동안에는 시계가 서 있어서, 그때 예약한 소리는 깨어나는 순간 한꺼번에 터진다.
        if (this.ctx.state === 'running') fn();
        schedule(min + Math.random() * (max - min));
      }, sec * 1000);
      this.timers.add(id);
    };
    // 들어서자마자 어디인지 들리도록 첫 소리는 앞당긴다.
    schedule(min * (0.1 + Math.random() * 0.5));
  }

  loop(sec: number, fn: (at: number) => void) {
    let next = this.ctx.currentTime + 0.1;
    const id = window.setInterval(() => {
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      if (next < now) next = now + 0.05;
      while (next < now + 0.25) {
        fn(next - now);
        next += sec;
      }
    }, 80);
    this.timers.add(id);
  }

  echo(sec: number, feedback: number, mix: number) {
    const delay = this.ctx.createDelay(1);
    delay.delayTime.value = sec;
    const back = this.ctx.createGain();
    back.gain.value = feedback;
    const wet = this.ctx.createGain();
    wet.gain.value = mix;
    this.out.connect(delay);
    delay.connect(back).connect(delay);
    delay.connect(wet).connect(this.destination);
    this.tails.push(delay, back, wet);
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
    // setTimeout과 setInterval의 번호는 같은 목록을 쓰므로 함께 지울 수 있다.
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers.clear();
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + sec);
    this.sources.forEach((s) => s.stop(t + sec + 0.05));
    window.setTimeout(() => this.out.disconnect(), (sec + 0.3) * 1000);
    window.setTimeout(() => this.tails.forEach((n) => n.disconnect()), (sec + 2.5) * 1000);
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
  bendTo?: number,
) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (bendTo) osc.frequency.exponentialRampToValueAtTime(bendTo, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** attack은 소리가 가장 커지는 시점(길이에 대한 비율). 0이면 부딪히는 소리가 된다. */
function playHit(
  ctx: AudioContext,
  out: AudioNode,
  buffer: AudioBuffer,
  freq: number,
  delay: number,
  dur: number,
  gain: number,
  q: number,
  attack = 0,
) {
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  if (attack > 0) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * attack);
  } else {
    g.gain.setValueAtTime(gain, t);
  }
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 2);
  src.stop(t + dur + 0.05);
}

/** 아이폰의 무음 스위치는 기본적으로 웹 오디오도 끈다. 소리를 켠 동안에는 음악 앱처럼 다루게 한다. */
function claimSpeaker(on: boolean) {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = on ? 'playback' : 'auto';
}

class AmbiencePlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** 배경 소리만 키운다. 휴대폰 스피커에서도 들리게 한다. */
  private boost: GainNode | null = null;
  private noise: NoiseBank | null = null;
  private layer: Layer | null = null;
  private playing: string | null = null;
  private scene = 'airport';
  private night = false;
  private enabled = false;
  private touched = false;
  private volume = 0.6;

  setScene(scene: string, night: boolean) {
    this.scene = scene;
    this.night = night;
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

  /**
   * 사용자가 화면을 누를 때마다 부른다. 브라우저는 조작 전의 소리를 막고,
   * 휴대폰은 전화나 화면 잠금 뒤에도 소리를 멈춰 두므로 그때마다 다시 깨운다.
   */
  unlock() {
    this.touched = true;
    this.sync();
  }

  /** 휴대폰에서 다른 앱으로 넘어가면 소리도 멈춘다. */
  setVisible(visible: boolean) {
    if (!this.ctx) return;
    if (visible) this.wake();
    else if (window.matchMedia('(pointer: coarse)').matches) void this.ctx.suspend().catch(() => undefined);
  }

  sfx(id: SfxId) {
    if (!this.enabled || this.ctx?.state !== 'running') return;
    const ctx = this.ctx;
    const out = this.master!;
    const noise = this.noise!;
    if (id === 'chime') {
      playTone(ctx, out, 987.77, 0, 1.2, 0.12, 'sine');
      playTone(ctx, out, 783.99, 0.36, 1.6, 0.12, 'sine');
    } else if (id === 'stamp') {
      playHit(ctx, out, noise.brown, 130, 0, 0.22, 3, 0.9);
      playHit(ctx, out, noise.white, 1800, 0, 0.05, 0.25, 0.8);
    } else if (id === 'step') {
      playHit(ctx, out, noise.brown, 240, 0, 0.07, 0.7, 1);
      playHit(ctx, out, noise.pink, 950, 0, 0.045, 0.14, 1.2);
    } else if (id === 'print') {
      for (let i = 0; i < 12; i++) playHit(ctx, out, noise.white, 2600, i * 0.055, 0.035, 0.16, 2.5);
    } else {
      playTone(ctx, out, 1318.5, 0, 0.16, 0.07, 'triangle');
      playTone(ctx, out, 1760, 0.08, 0.4, 0.07, 'triangle');
    }
  }

  /** 아이폰은 전화가 끝난 뒤 suspended가 아니라 interrupted 상태로 남는다. */
  private wake() {
    if (this.enabled && this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }

  private ensure(): boolean {
    if (this.ctx) return true;
    const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return false;
    const ctx = new Context();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.boost = ctx.createGain();
    this.boost.gain.value = 1.8;
    this.boost.connect(this.master);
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
      if (!this.layer) return;
      this.layer.fadeOutAndStop(0.4);
      this.layer = null;
      this.playing = null;
      claimSpeaker(false);
      return;
    }
    if (!this.touched) return;
    claimSpeaker(true);
    if (!this.ensure()) return;
    this.wake();
    const wanted = `${this.scene}${this.night ? ':night' : ''}`;
    if (this.playing === wanted) return;
    this.layer?.fadeOutAndStop(1.2);
    const layer = new Layer(this.ctx!, this.boost!, this.noise!);
    SOUNDSCAPES[this.scene].play(layer, this.night);
    layer.fadeIn(1.2);
    this.layer = layer;
    this.playing = wanted;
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
