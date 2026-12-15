import type { AmbienceId, City, Leg, Spot } from '../data/types';

/**
 * 장소마다 다른 배경 소리의 악보. 음원 파일 없이 합성하며, 실제 연주는 timeAndSound.ts가 한다.
 * 휴대폰 스피커는 300Hz 아래를 거의 내지 못하므로 장소를 알아보게 하는 소리는 그 위에 둔다.
 */

export type NoiseColor = 'white' | 'pink' | 'brown';

/** 악보가 쓸 수 있는 악기들 */
export interface SoundKit {
  /** 필터를 거친 노이즈를 계속 깔아 둔다. sway는 [초당 횟수, 깊이]만큼 음량을 출렁이게 한다. */
  bed(color: NoiseColor, filter: BiquadFilterType, freq: number, gain: number, q?: number, sway?: [number, number]): void;
  drone(freq: number, gain: number, type?: OscillatorType): void;
  /** bendTo를 주면 음이 그 높이까지 미끄러진다. */
  tone(freq: number, delay: number, dur: number, gain: number, type?: OscillatorType, bendTo?: number): void;
  /** 사람이나 동물의 목소리. formant가 입 모양이다. */
  voice(freq: number, delay: number, dur: number, gain: number, formant: number, bendTo?: number): void;
  /** 짧게 부딪히는 소리 */
  hit(color: NoiseColor, freq: number, delay: number, dur: number, gain: number, q?: number): void;
  /** 다가왔다 멀어지는 소리 */
  swell(color: NoiseColor, freq: number, delay: number, dur: number, gain: number, q?: number): void;
  /** min~max초 사이의 불규칙한 간격으로 반복한다. */
  every(min: number, max: number, fn: () => void): void;
  /** 박자에 맞춰 정확히 sec초마다 반복한다. 받은 지연 시간을 모든 소리에 더해야 한다. */
  loop(sec: number, fn: (at: number) => void): void;
  /** 벽에 부딪혀 돌아오는 울림 */
  echo(sec: number, feedback: number, mix: number): void;
}

export interface Soundscape {
  label: string;
  play: (l: SoundKit, night: boolean) => void;
}

/* ---------- 여러 장소가 나눠 쓰는 소리 ---------- */

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/**
 * 사람들의 웅성거림. 노이즈를 깔면 바람이나 파도로 들리므로, 알아들을 수 없는 짧은 말소리를 겹친다.
 * 계속 깔리는 노이즈는 정적을 메울 만큼만 남긴다.
 */
function murmur(l: SoundKit, gain: number) {
  l.bed('pink', 'bandpass', 700, gain * 0.05, 1);
  l.every(0.25, 0.9, () => {
    const pitch = rand(105, 250);
    const syllables = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < syllables; i++) l.voice(pitch * rand(0.9, 1.12), i * rand(0.13, 0.18), 0.13, gain * rand(0.1, 0.24), pick([480, 650, 850, 1100]));
  });
}

/** 높은 곳이나 나무 사이의 바람. 길거리에는 쓰지 않는다. */
const wind = (l: SoundKit, gain: number) => l.bed('pink', 'bandpass', 640, gain * 0.3, 1.6, [0.11, 0.5]);

/** 멀리 지나가는 차: 바람 소리가 되지 않도록 낮은 엔진 음으로 만든다. */
const traffic = (l: SoundKit, gain: number) =>
  l.every(5, 11, () => {
    const f = rand(95, 135);
    for (const r of [1, 2.02, 3.01]) l.tone(f * r * 1.06, 0, 2.2, (gain * 0.07) / r, 'triangle', f * r * 0.9);
  });

/** 잔물결: 쏴 하는 소리 대신 찰랑이는 물방울 */
const water = (l: SoundKit, gain: number) => {
  l.bed('pink', 'bandpass', 620, gain * 0.08, 0.6);
  l.every(0.25, 0.9, () => {
    const f = rand(420, 900);
    l.tone(f, 0, 0.09, gain * 0.22, 'sine', f * 1.6);
    if (Math.random() > 0.5) l.tone(f * 1.2, 0.1, 0.08, gain * 0.14, 'sine', f * 1.8);
  });
};
const crickets = (l: SoundKit, gain = 0.02) =>
  l.every(0.6, 1.3, () => {
    for (let i = 0; i < 4; i++) l.tone(4150, i * 0.055, 0.04, gain);
  });

const birds = (l: SoundKit, min: number, max: number, gain = 0.045) =>
  l.every(min, max, () => {
    const base = rand(2200, 3400);
    const notes = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < notes; i++) l.tone(base, i * 0.13, 0.1, gain, 'sine', base * rand(1.08, 1.3));
  });

function bell(l: SoundKit, freq: number, dur: number, gain: number, delay = 0) {
  [1, 2.01, 3.02, 4.23].forEach((r, i) => l.tone(freq * r, delay, dur / (1 + i * 0.5), gain / (i + 1)));
}

const coin = (l: SoundKit, delay = 0) => {
  l.tone(3100, delay, 0.12, 0.05, 'triangle');
  l.tone(4400, delay + 0.06, 0.2, 0.04, 'triangle');
  l.hit('brown', 480, delay + 0.16, 0.09, 0.7, 2);
};

const clink = (l: SoundKit, delay = 0) => {
  const f = rand(2500, 3300);
  l.tone(f, delay, 0.35, 0.06);
  l.tone(f * 1.52, delay + 0.02, 0.28, 0.035);
};

/** 상인이 외치는 소리 */
function shout(l: SoundKit, pitch: number, syllables: number, gain: number) {
  for (let i = 0; i < syllables; i++) {
    const last = i === syllables - 1;
    l.voice(pitch * rand(0.95, 1.1), i * 0.17, last ? 0.5 : 0.15, gain, pick([650, 900, 1150]), last ? pitch * 1.28 : undefined);
  }
}

function laugh(l: SoundKit, gain: number) {
  const pitch = rand(170, 300);
  const n = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) l.voice(pitch * (1.2 - i * 0.05), i * 0.15, 0.1, gain * (1 - i * 0.1), 900);
}

/** 지지는 소리. 길게 끌면 기름 솥, 짧게 끊으면 철판이다. */
const sizzle = (l: SoundKit, dur: number, gain: number) => {
  l.swell('white', 4600, 0, dur, gain, 0.8);
  for (let i = 0; i < dur * 9; i++) l.hit('white', rand(2500, 6000), rand(0, dur), 0.02, gain * 2, 2);
};

/** 머리 위나 골목 옆으로 전철이 지나간다. */
function trainPass(l: SoundKit, gain: number) {
  l.swell('brown', 420, 0, 5, gain * 1.6, 0.6);
  l.swell('pink', 1300, 0.3, 4.4, gain * 0.35, 0.8);
  for (let t = 1; t < 4; t += 0.55) {
    l.hit('brown', 620, t, 0.07, gain * 1.6, 2);
    l.hit('brown', 720, t + 0.13, 0.07, gain * 1.2, 2);
  }
}

function tuktuk(l: SoundKit, gain: number) {
  for (let i = 0; i < 46; i++) l.hit('brown', 560 + i * 4, i * 0.052, 0.04, gain * Math.sin((Math.PI * (i + 1)) / 47), 2.5);
}

/** 음계 위를 한 칸씩 오르내리는 즉흥 가락 */
function tune(scale: readonly number[], notes: number, step: number, play: (freq: number, at: number) => void) {
  let i = Math.floor(Math.random() * scale.length);
  for (let n = 0; n < notes; n++) {
    play(scale[i], n * step);
    i = Math.min(scale.length - 1, Math.max(0, i + pick([-2, -1, -1, 1, 1, 2])));
  }
}

const koto = (l: SoundKit, freq: number, at: number, gain = 0.1) => {
  l.tone(freq * 1.012, at, 1.5, gain, 'triangle', freq);
  l.tone(freq * 2, at, 0.5, gain * 0.35);
};

const ranat = (l: SoundKit, freq: number, at: number, gain = 0.09) => {
  l.tone(freq, at, 0.38, gain);
  l.tone(freq * 3.9, at, 0.07, gain * 0.5);
};

/** 일본 전통 음계(미야코부시) */
const MIYAKO = [293.66, 311.13, 392, 440, 466.16, 587.33, 622.25, 783.99];
/** 옛 유행가에 쓰던 다섯 음 */
const YONANUKI = [440, 493.88, 523.25, 659.25, 698.46, 880];
/** 한 옥타브를 일곱으로 똑같이 나눈 태국 음계 */
const THAI = Array.from({ length: 9 }, (_, i) => 440 * 2 ** (i / 7));

/* ---------- 공항 ---------- */

function lobby(l: SoundKit, crowd: number) {
  l.bed('brown', 'bandpass', 340, 0.05, 0.8);
  murmur(l, crowd);
}

const suitcase = (l: SoundKit) => {
  for (let i = 0; i < 12; i++) l.hit('brown', 640, i * 0.07, 0.05, 0.4, 2);
};

/* ---------- 탈것과 공용 장소 ---------- */

const COMMON: Record<AmbienceId, Soundscape> & Record<string, Soundscape> = {
  airport: {
    label: '공항 로비',
    play(l) {
      lobby(l, 0.2);
      l.every(11, 20, () => [523.25, 659.25, 783.99].forEach((f, i) => l.tone(f, i * 0.32, 1.6, 0.07)));
      l.every(3, 7, () => suitcase(l));
    },
  },
  cabin: {
    label: '기내',
    play(l) {
      l.bed('brown', 'lowpass', 480, 0.6, 0.5, [0.07, 0.12]);
      l.bed('pink', 'bandpass', 1100, 0.13, 0.6);
      l.drone(126.5, 0.03);
      l.every(16, 30, () => {
        l.tone(987.77, 0, 1.2, 0.06);
        l.tone(783.99, 0.35, 1.5, 0.06);
      });
    },
  },
  train: {
    label: '전철 안',
    play(l) {
      l.bed('brown', 'lowpass', 460, 0.5, 0.7, [0.18, 0.2]);
      l.bed('pink', 'bandpass', 900, 0.09, 1);
      l.loop(1.1, (at) => {
        l.hit('brown', 520, at, 0.08, 0.9, 2);
        l.hit('brown', 600, at + 0.15, 0.08, 0.7, 2);
      });
      l.every(12, 22, () => [659.25, 880, 1108.73].forEach((f, i) => l.tone(f, i * 0.2, 0.8, 0.05, 'triangle')));
    },
  },
  metro: {
    label: '지하철 안',
    play(l) {
      l.echo(0.09, 0.45, 0.35);
      l.bed('pink', 'bandpass', 640, 0.26, 1.2, [0.3, 0.4]);
      l.bed('brown', 'lowpass', 400, 0.4);
      l.every(5, 10, () => l.tone(1900, 0, 1.6, 0.018, 'sawtooth', 2500));
      l.loop(0.82, (at) => l.hit('brown', 460, at, 0.07, 0.7, 2));
      l.every(10, 18, () => [1046.5, 783.99].forEach((f, i) => l.tone(f, i * 0.28, 0.9, 0.06)));
    },
  },
  road: {
    label: '택시 안',
    play(l) {
      l.bed('brown', 'lowpass', 420, 0.5, 0.7, [0.12, 0.25]);
      l.drone(144, 0.03, 'triangle');
      l.every(4, 9, () => l.swell('pink', 800, 0, 1.6, 0.06, 0.8));
      l.every(10, 18, () => l.tone(466, 0, 0.2, 0.035, 'square'));
      // 깜빡이
      l.every(7, 13, () => {
        for (let i = 0; i < 6; i++) l.hit('white', i % 2 ? 1500 : 2100, i * 0.38, 0.02, 0.22, 3);
      });
    },
  },
  bus: {
    label: '버스 안',
    play(l) {
      l.bed('brown', 'lowpass', 380, 0.65, 0.7, [0.2, 0.3]);
      murmur(l, 0.08);
      l.every(8, 15, () => l.swell('white', 3200, 0, 0.9, 0.06, 0.6));
      l.every(9, 16, () => l.tone(1318.5, 0, 0.7, 0.06));
    },
  },
  boat: {
    label: '배 위',
    play(l) {
      water(l, 0.28);
      l.loop(0.14, (at) => l.hit('brown', 430, at, 0.06, 0.42, 1.6));
      l.every(14, 26, () => l.voice(220, 0, 1.4, 0.1, 480));
    },
  },
  walk: {
    label: '걷는 길',
    play(l, night) {
      wind(l, 0.08);
      murmur(l, night ? 0.04 : 0.09);
      if (night) crickets(l);
      else birds(l, 3, 7);
    },
  },
  market: {
    label: '시장',
    play(l, night) {
      murmur(l, night ? 0.12 : 0.28);
      l.every(3, 7, () => shout(l, rand(190, 280), 3, 0.1));
      l.every(2.5, 6, () => sizzle(l, 0.9, 0.04));
    },
  },
  street: {
    label: '거리',
    play(l, night) {
      murmur(l, night ? 0.12 : 0.22);
      traffic(l, 0.35);
    },
  },
  cafe: {
    label: '카페',
    play(l) {
      murmur(l, 0.1);
      l.every(0.7, 1.9, () => l.tone(pick([261.63, 311.13, 349.23, 392, 466.16, 523.25]), 0, 1.9, 0.05, 'triangle'));
      l.every(3, 8, () => clink(l));
    },
  },
  temple: {
    label: '경내',
    play(l, night) {
      wind(l, 0.08);
      l.every(9, 17, () => bell(l, 392, 5.5, 0.09));
      if (night) crickets(l);
      else birds(l, 3, 7);
    },
  },
  park: {
    label: '공원',
    play(l, night) {
      wind(l, 0.1);
      if (night) crickets(l, 0.028);
      else birds(l, 1.2, 3.8);
    },
  },
  night: {
    label: '밤거리',
    play(l) {
      traffic(l, 0.3);
      murmur(l, 0.06);
      crickets(l);
    },
  },
};

/* ---------- 걸어가는 길은 도시마다 다르다 ---------- */

const WALKS: Record<string, Soundscape> = {
  'walk-osaka': {
    label: '오사카 골목길',
    play(l, night) {
      murmur(l, night ? 0.08 : 0.15);
      l.every(5, 10, () => [0, 0.16].forEach((d) => l.tone(2350, d, 0.3, 0.06, 'triangle')));
      l.every(4, 9, () => laugh(l, 0.07));
      l.every(6, 12, () => tune(YONANUKI, 6, 0.19, (f, at) => l.tone(f, at, 0.2, 0.03, 'square')));
    },
  },
  'walk-tokyo': {
    label: '도쿄 골목길',
    play(l, night) {
      murmur(l, night ? 0.05 : 0.1);
      l.every(13, 22, () => trainPass(l, 0.12));
      l.every(5, 9, () => [1480, 1480, 1175].forEach((f, i) => l.tone(f, i * 0.22, 0.2, 0.045)));
      if (night) crickets(l);
      else l.every(6, 12, () => [0, 0.45].forEach((d) => l.voice(520, d, 0.3, 0.07, 1250, 430)));
    },
  },
  'walk-bangkok': {
    label: '방콕 골목길',
    play(l, night) {
      murmur(l, night ? 0.07 : 0.12);
      l.every(5, 10, () => tuktuk(l, 0.5));
      l.every(7, 13, () => tune(THAI, 6, 0.16, (f, at) => ranat(l, f, at, 0.05)));
      if (night) crickets(l, 0.026);
      else birds(l, 3, 6);
    },
  },
};

/* ---------- 장소 ---------- */

const SPOTS: Record<string, Soundscape> = {
  /* 오사카 */
  kix: {
    label: '캐리어 바퀴, 공항 안내음',
    play(l, night) {
      lobby(l, night ? 0.1 : 0.18);
      l.every(2, 5, () => suitcase(l));
      l.every(10, 17, () => [698.46, 880, 1046.5, 1396.9].forEach((f, i) => l.tone(f, i * 0.26, 1.5, 0.08)));
    },
  },
  kuromon: {
    label: '상인들의 외침, 가리비 굽는 소리',
    play(l, night) {
      l.echo(0.16, 0.35, 0.3);
      murmur(l, night ? 0.07 : 0.24);
      if (night) {
        l.drone(480, 0.0015, 'triangle');
        l.every(5, 9, () => l.hit('white', 1400, 0, 0.5, 0.3, 1));
        l.every(1.6, 4, () => [0, 0.5, 1].forEach((d) => l.hit('brown', 900, d, 0.06, 0.6, 2)));
        return;
      }
      l.every(1.6, 4, () => shout(l, rand(190, 260), pick([3, 4, 5]), 0.15));
      l.every(2.5, 5, () => sizzle(l, 1.6, 0.06));
      l.every(9, 16, () => {
        for (let i = 0; i < 9; i++) l.tone(i % 2 ? 2093 : 1975, i * 0.09, 0.3, 0.05, 'triangle');
      });
    },
  },
  dotonbori: {
    label: '네온 간판 노래, 북소리, 운하',
    play(l, night) {
      water(l, 0.14);
      murmur(l, night ? 0.24 : 0.18);
      // 가게마다 틀어 놓은 간판 노래
      const song = [784, 880, 1046.5, 880, 784, 659.25, 784, 0, 659.25, 784, 880, 784, 659.25, 587.33, 523.25, 0];
      l.loop(6.4, (at) => song.forEach((f, i) => f && l.tone(f, at + i * 0.2, 0.17, 0.035, 'square')));
      l.loop(1.6, (at) =>
        [0, 0.8, 1.2].forEach((d) => {
          l.tone(210, at + d, 0.25, 0.3, 'sine', 95);
          l.hit('brown', 700, at + d, 0.06, 0.7, 1.5);
        }),
      );
      l.every(5, 10, () => laugh(l, 0.08));
    },
  },
  hozenji: {
    label: '이끼에 떨어지는 물, 작은 종',
    play(l, night) {
      l.echo(0.23, 0.5, 0.45);
      l.bed('pink', 'lowpass', 700, 0.05);
      l.every(0.5, 1.5, () => {
        const f = rand(900, 1700);
        l.tone(f, 0, 0.12, 0.09, 'sine', f * 1.7);
      });
      l.every(7, 13, () => l.swell('white', 2200, 0, 1.6, 0.12, 0.8));
      l.every(8, 14, () => bell(l, 880, 4.5, 0.08));
      l.every(6, 11, () => tune(MIYAKO, 4, 0.55, (f, at) => koto(l, f, at, 0.07)));
      if (night) crickets(l, 0.012);
    },
  },
  amemura: {
    label: '레코드 가게의 힙합 비트',
    play(l, night) {
      murmur(l, 0.1);
      l.bed('white', 'highpass', 5000, 0.008);
      l.every(0.2, 0.7, () => l.hit('white', rand(2000, 5000), 0, 0.012, 0.12, 2));
      const beat = 60 / 88;
      const loud = night ? 1.25 : 1;
      l.loop(beat * 4, (at) => {
        [0, 1.5, 2.5].forEach((b) => {
          l.tone(190, at + b * beat, 0.2, 0.42 * loud, 'sine', 60);
          l.hit('brown', 1100, at + b * beat, 0.03, 0.8, 1);
        });
        [1, 3].forEach((b) => l.hit('white', 1900, at + b * beat, 0.16, 0.3 * loud, 0.7));
        for (let i = 0; i < 8; i++) l.hit('white', 8000, at + i * beat * 0.5 + (i % 2 ? 0.05 : 0), 0.035, 0.1, 1);
        [311.13, 392, 466.16, 587.33].forEach((f) => l.tone(f, at, 1.1, 0.03, 'triangle'));
        [261.63, 349.23, 415.3, 523.25].forEach((f) => l.tone(f, at + beat * 2.5, 0.9, 0.03, 'triangle'));
      });
    },
  },
  shinsekai: {
    label: '장기 두는 소리, 튀김 기름, 옛 유행가',
    play(l, night) {
      murmur(l, 0.13);
      l.bed('white', 'bandpass', 4300, night ? 0.012 : 0.008, 0.9);
      l.every(1.4, 3.6, () => {
        l.hit('brown', 1500, 0, 0.04, 1.6, 4);
        l.tone(1250, 0, 0.05, 0.08, 'triangle');
      });
      l.every(3.5, 6, () => tune(YONANUKI, 7, 0.34, (f, at) => {
        l.tone(f, at, 0.42, 0.045, 'sawtooth', f * 0.985);
        l.hit('white', 2600, at, 0.02, 0.07, 2);
      }));
      l.every(7, 12, () => [523, 659, 784, 1047, 1319].forEach((f, i) => l.tone(f, i * 0.07, 0.07, 0.03, 'square')));
    },
  },
  umeda: {
    label: '173미터 높이의 바람',
    play(l, night) {
      wind(l, 0.42);
      l.every(4, 8, () => l.swell('pink', rand(900, 1500), 0, 3.5, 0.06, 5));
      l.every(4.5, 8, () => {
        const root = pick([523.25, 587.33, 698.46]);
        [1, 1.5, 2.25].forEach((r, i) => l.tone(root * r, i * 0.5, 4, night ? 0.05 : 0.035));
      });
    },
  },
  nakazakicho: {
    label: '풍경 소리, 자전거 벨, 고양이',
    play(l, night) {
      wind(l, 0.05);
      l.every(1.4, 3.4, () => {
        const f = pick([2093, 2349, 2637, 3136]);
        l.tone(f, 0, 1.6, 0.06);
        l.tone(f * 1.5, 0.12, 1.1, 0.03);
      });
      l.every(8, 14, () => [0, 0.14, 0.5, 0.64].forEach((d) => l.tone(1870, d, 0.35, 0.07, 'triangle')));
      l.every(7, 13, () => l.voice(560, 0, 0.65, 0.12, 1500, 400));
      // 잡화점의 오르골
      l.every(5, 9, () => tune([1046.5, 1174.7, 1318.5, 1568, 1760], 6, 0.3, (f, at) => l.tone(f, at, 0.9, 0.04, 'triangle')));
      if (night) crickets(l, 0.014);
    },
  },

  /* 도쿄 */
  nrt: {
    label: '넘어가는 전광판, 안내 방송',
    play(l, night) {
      lobby(l, night ? 0.08 : 0.15);
      l.every(3, 6, () => {
        for (let i = 0; i < 22; i++) l.hit('white', rand(1500, 2600), i * 0.04 + rand(0, 0.02), 0.02, 0.2, 3);
      });
      l.every(8, 14, () => {
        l.tone(1174.7, 0, 1.2, 0.08);
        l.tone(880, 0.45, 1.6, 0.08);
        for (let i = 0; i < 9; i++) l.voice(rand(230, 300), 1.6 + i * 0.16, 0.13, 0.06, pick([700, 1100, 1700]));
      });
      if (night) l.every(5, 8, () => [880, 1108.7, 1318.5].forEach((f, i) => l.tone(f, i * 0.12, 0.12, 0.04, 'square')));
    },
  },
  asakusa: {
    label: '큰 종, 새전함의 동전, 고토 가락',
    play(l, night) {
      murmur(l, night ? 0.03 : 0.12);
      l.every(9, 15, () => {
        bell(l, 196, 7, 0.2);
        bell(l, 392, 5, 0.1);
      });
      l.every(night ? 5 : 1.8, night ? 10 : 4, () => coin(l));
      l.every(4, 7, () => tune(MIYAKO, 6, 0.36, (f, at) => koto(l, f, at)));
      l.every(9, 16, () => [0, 0.42].forEach((d) => l.hit('white', 1500, d, 0.06, 0.6, 2.5)));
      if (night) crickets(l, 0.014);
    },
  },
  hoppy: {
    label: '건배 소리, 웃음, 라디오 경마 중계',
    play(l, night) {
      murmur(l, night ? 0.26 : 0.2);
      l.every(1.6, 4, () => {
        clink(l);
        clink(l, 0.07);
      });
      l.every(2.5, 5, () => laugh(l, 0.14));
      l.every(5, 8, () => {
        for (let i = 0; i < 26; i++) l.voice(210 + i * 5, i * 0.1, 0.08, 0.05, pick([1500, 1900, 2300]));
      });
      l.every(4, 8, () => sizzle(l, 1.3, 0.035));
    },
  },
  ameyoko: {
    label: '머리 위로 지나가는 전철, 떨이 손뼉',
    play(l, night) {
      murmur(l, night ? 0.16 : 0.26);
      l.every(8, 14, () => trainPass(l, 0.42));
      l.every(2.5, 5, () => {
        [0, 0.24, 0.48].forEach((d) => l.hit('white', 1300, d, 0.06, 0.6, 1.2));
        if (!night) shout(l, rand(150, 190), 4, 0.15);
      });
    },
  },
  shibuya: {
    label: '횡단보도 신호음, 대형 화면의 음악',
    play(l, night) {
      murmur(l, night ? 0.22 : 0.26);
      traffic(l, 0.35);
      // 새소리를 흉내 낸 횡단보도 신호
      l.every(6, 9, () => {
        for (let i = 0; i < 5; i++) {
          l.tone(2700, i * 0.75, 0.1, 0.08, 'sine', 3300);
          l.tone(3100, i * 0.75 + 0.14, 0.13, 0.07, 'sine', 2300);
        }
      });
      const step = 60 / 126 / 2;
      const arp = [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 880, 783.99];
      l.loop(step * 8, (at) => arp.forEach((f, i) => l.tone(f, at + i * step, 0.16, 0.026, 'sawtooth')));
    },
  },
  nonbei: {
    label: '숯불, 선로 옆 골목의 재즈',
    play(l, night) {
      l.echo(0.12, 0.3, 0.25);
      murmur(l, 0.08);
      l.every(0.15, 0.7, () => l.hit('white', rand(1800, 4200), 0, 0.018, 0.3, 3));
      const beat = 60 / 104;
      const lines = [
        [220, 261.63, 329.63, 311.13],
        [293.66, 349.23, 440, 415.3],
        [246.94, 329.63, 415.3, 329.63],
      ];
      l.loop(beat * 4, (at) => {
        pick(lines).forEach((f, i) => l.tone(f, at + i * beat, 0.5, 0.13, 'triangle'));
        [0, 1, 1.67, 2, 3, 3.67].forEach((b) => l.hit('white', 6500, at + b * beat, 0.07, 0.07, 1));
        if (Math.random() > 0.45) tune([440, 523.25, 587.33, 622.25, 659.25, 783.99], 5, beat * 0.67, (f, t) => l.tone(f, at + t, 0.35, 0.045, 'triangle'));
      });
      l.every(14, 24, () => trainPass(l, 0.25));
      if (night) l.every(5, 10, () => laugh(l, 0.1));
    },
  },
  shimokitazawa: {
    label: '드럼 연습, 기타 치는 사람',
    play(l, night) {
      murmur(l, night ? 0.12 : 0.08);
      const beat = 60 / 112;
      const chords = [
        [329.63, 415.3, 493.88, 659.25],
        [277.18, 329.63, 415.3, 554.37],
        [440, 554.37, 659.25, 880],
        [246.94, 493.88, 622.25, 739.99],
      ];
      let bar = 0;
      l.loop(beat * 4, (at) => {
        const chord = chords[bar++ % chords.length];
        [0, 1, 2, 3, 2, 1, 2, 3].forEach((n, i) => {
          l.tone(chord[n], at + i * beat * 0.5, 0.6, 0.06, 'triangle');
          l.tone(chord[n] * 2, at + i * beat * 0.5, 0.2, 0.02, 'sawtooth');
        });
        // 벽 너머의 드럼은 네 마디 중 세 마디만 친다.
        if (bar % 4 === 0) return;
        [0, 2].forEach((b) => l.hit('brown', 420, at + b * beat, 0.14, 1.1, 1));
        [1, 3].forEach((b) => l.hit('pink', 1100, at + b * beat, 0.12, 0.45, 0.8));
      });
    },
  },
  shinjuku: {
    label: '역 멜로디, 파친코, 빌딩 바람',
    play(l, night) {
      murmur(l, 0.16);
      traffic(l, night ? 0.45 : 0.35);
      l.every(8, 13, () => {
        const jingle = [1318.5, 1174.7, 1046.5, 1174.7, 1318.5, 1568, 2093, 1568, 1318.5, 1568];
        jingle.forEach((f, i) => {
          l.tone(f, i * 0.17, 0.8, 0.06);
          l.tone(f / 2, i * 0.17, 0.4, 0.03, 'triangle');
        });
      });
      l.every(night ? 2.5 : 5, night ? 5 : 9, () => {
        for (let i = 0; i < 34; i++) l.hit('white', rand(3500, 6500), rand(0, 1.8), 0.02, 0.16, 5);
        for (let i = 0; i < 10; i++) l.tone(1200 + (i % 3) * 300, i * 0.08, 0.06, 0.018, 'square');
      });
    },
  },

  /* 방콕 */
  bkk: {
    label: '택시 호루라기, 자동문의 더운 바람',
    play(l, night) {
      lobby(l, night ? 0.12 : 0.19);
      l.every(5, 9, () => {
        for (let i = 0; i < 14; i++) l.tone(i % 2 ? 2500 : 2750, i * 0.035, 0.05, 0.045, 'triangle');
        l.tone(2650, 0.6, 0.35, 0.05, 'triangle');
      });
      l.every(6, 11, () => l.swell('white', 1500, 0, 1.2, 0.03, 0.6));
      l.every(9, 15, () => [0, 2, 4, 7].forEach((n, i) => ranat(l, THAI[n], i * 0.24, 0.11)));
    },
  },
  watpho: {
    label: '처마 끝 작은 종, 염불, 시주 그릇',
    play(l, night) {
      l.bed('pink', 'bandpass', 600, 0.01, 0.7);
      l.every(0.5, 1.8, () => {
        const f = pick([2637, 2960, 3322, 3729]);
        l.tone(f, 0, 1.2, 0.045);
        l.tone(f * 2.4, 0, 0.4, 0.015);
      });
      // 낮게 이어지는 염불
      l.loop(4.8, (at) =>
        [0, 0.6, 1.2, 1.8, 2.4, 3, 3.6].forEach((d, i) => l.voice(i === 6 ? 139 : 156, at + d, i === 6 ? 1 : 0.52, 0.12, i % 2 ? 480 : 640)),
      );
      l.every(3, 6, () => {
        for (let i = 0; i < 8; i++) l.tone(1500 + (i % 4) * 90, i * 0.3, 0.4, 0.05, 'triangle');
      });
      if (night) l.every(6, 11, () => tuktuk(l, 0.25));
      else birds(l, 5, 10);
    },
  },
  thatien: {
    label: '선풍기, 얼음 잔, 강배 엔진',
    play(l, night) {
      // 느리게 도는 선풍기
      l.loop(1.5, (at) => l.swell('pink', 850, at, 1.1, 0.04, 1.2));
      water(l, 0.09);
      l.every(2.5, 5, () => {
        for (let i = 0; i < 4; i++) l.tone(rand(2600, 3900), i * 0.11 + rand(0, 0.04), 0.18, 0.05);
      });
      l.every(9, 16, () => {
        for (let i = 0; i < 40; i++) l.hit('brown', 480, i * 0.085, 0.06, 0.5 * Math.sin((Math.PI * (i + 1)) / 41), 2);
      });
      const chords = [
        [349.23, 440, 523.25, 659.25],
        [329.63, 392, 493.88, 587.33],
      ];
      let bar = 0;
      l.loop(3.2, (at) => {
        const c = chords[bar++ % 2];
        [0, 2, 1, 3].forEach((n, i) => l.tone(c[n], at + i * 0.4, 1.3, night ? 0.065 : 0.05, 'triangle'));
      });
    },
  },
  watarun: {
    label: '강물, 태국 실로폰 가락, 긴 징',
    play(l, night) {
      water(l, 0.26);
      l.every(3.5, 6, () => tune(THAI, 12, 0.15, (f, at) => ranat(l, f, at)));
      l.every(11, 18, () => {
        bell(l, 262, 7, 0.16);
        l.tone(266, 0, 6, 0.1);
      });
      if (night) crickets(l);
      else birds(l, 6, 12);
    },
  },
  yaowarat: {
    label: '웍 두드리는 소리, 경적, 툭툭',
    play(l, night) {
      const busy = night ? 1 : 0.6;
      murmur(l, 0.24 * busy);
      l.bed('pink', 'bandpass', 620, 0.025 * busy, 1, [2.3, 0.4]);
      l.every(1.6, 3.6, () => {
        const n = 3 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) {
          l.tone(rand(1500, 1750), i * 0.19, 0.16, 0.07, 'triangle');
          l.hit('white', 3600, i * 0.19, 0.06, 0.28, 2);
        }
        sizzle(l, 1.4, 0.05 * busy);
      });
      l.every(4, 9, () => [0, 0.22].forEach((d) => [420, 525].forEach((f) => l.tone(f, d, 0.16, 0.05, 'square'))));
      l.every(6, 11, () => tuktuk(l, 0.75));
      l.every(3, 7, () => shout(l, rand(230, 320), 3, 0.11 * busy));
    },
  },
  talatnoi: {
    label: '엔진 고치는 망치, 새장의 새',
    play(l, night) {
      l.echo(0.19, 0.42, 0.38);
      wind(l, 0.05);
      if (night) {
        crickets(l, 0.016);
        l.loop(2.4, (at) => [392, 466.16, 587.33].forEach((f, i) => l.tone(f, at + i * 0.6, 1.1, 0.05, 'triangle')));
      } else {
        l.every(1.1, 2.4, () => {
          for (let i = 0; i < 12; i++) l.tone(rand(2800, 4200), i * 0.09, 0.07, 0.035, 'sine', rand(2600, 4600));
        });
      }
      l.every(night ? 7 : 2.5, night ? 13 : 5, () => {
        const f = rand(780, 1000);
        [0, 0.38, 0.76, 0.95].forEach((d) => {
          l.tone(f, d, 0.45, 0.08, 'triangle');
          l.tone(f * 2.76, d, 0.25, 0.05);
          l.hit('white', 2800, d, 0.03, 0.4, 2);
        });
      });
      l.every(8, 14, () => {
        for (let i = 0; i < 16; i++) l.hit('brown', 500, i * (0.16 - i * 0.005), 0.09, 0.7, 1.6);
      });
    },
  },
  lumphini: {
    label: '뻐꾸기 닮은 새, 분수, 달리는 발소리',
    play(l, night) {
      l.bed('white', 'bandpass', 2600, 0.01, 0.5);
      if (night) crickets(l, 0.034);
      else {
        birds(l, 1.4, 3.6, 0.06);
        l.every(5, 9, () => {
          for (let i = 0; i < 4; i++) {
            l.tone(900 + i * 70, i * 0.8, 0.18, 0.09);
            l.tone(1050 + i * 80, i * 0.8 + 0.2, 0.36, 0.1, 'sine', 1400 + i * 90);
          }
        });
      }
      l.every(6, 11, () => {
        for (let i = 0; i < 12; i++) l.hit('brown', i % 2 ? 620 : 540, i * 0.31, 0.06, 0.8 * Math.sin((Math.PI * (i + 1)) / 13), 1.6);
      });
    },
  },
  mahanakhon: {
    label: '314미터 바람, 먼 천둥, 전철 차임',
    play(l, night) {
      wind(l, 0.3);
      l.bed('white', 'bandpass', 2100, 0.008, 4, [0.13, 0.9]);
      l.every(8, 13, () => [783.99, 659.25, 987.77].forEach((f, i) => l.tone(f, i * 0.3, 1.2, 0.07)));
      l.every(night ? 7 : 14, night ? 13 : 24, () => {
        l.swell('brown', 380, 0, 4.5, 1.1, 0.5);
        l.swell('brown', 560, 0.9, 2.2, 0.5, 0.6);
      });
      l.loop(7, (at) => [220, 329.63, 440, 554.37].forEach((f, i) => l.tone(f, at + i * 0.9, 5, 0.045, 'triangle')));
    },
  },
};

export const SOUNDSCAPES: Record<string, Soundscape> = { ...COMMON, ...WALKS, ...SPOTS };

/** 장소 전용 소리가 없으면(새로 추가한 도시 등) 그 장소의 ambience를 쓴다. */
export const spotSound = (spot: Spot): string => (spot.id in SPOTS ? spot.id : spot.ambience);

export function legSound(leg: Leg, city: City): string {
  switch (leg.mode) {
    case 'walk':
      return `walk-${city.id}` in WALKS ? `walk-${city.id}` : 'walk';
    case 'taxi':
      return 'road';
    default:
      return leg.mode;
  }
}
