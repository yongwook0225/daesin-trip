import type { Kit } from './kit';

/**
 * 길가 건물. 모두 정면이 +z를 보고, 정면의 바닥 중앙이 원점이며, 몸통은 -z로 뻗는다.
 */

type Rand = () => number;

const WORDS = {
  jp: ['酒場', '喫茶', 'ラーメン', '古本', '薬局', '寿司', '洋服', '銭湯', '花屋', '写真', '焼鳥', '珈琲', '理髪', '居酒屋'],
  th: ['กาแฟ', 'ร้านยา', 'ตัดผม', 'ข้าวมันไก่', 'ก๋วยเตี๋ยว', 'ดอกไม้', 'นวดไทย', 'ผลไม้'],
};
const SIGN_COLORS = ['#c8321f', '#1d6f8f', '#c97f10', '#2d7f5b', '#7a3fa8', '#1f2a44', '#b0204f'];
const WALLS = {
  jp: ['#cfc5b4', '#b9a790', '#a8705a', '#8f9aa3', '#d9d2c4', '#7f8f8a', '#c7a27c', '#e4ded2', '#94735f'],
  th: ['#e8c9a0', '#9fc4b6', '#e6b3a1', '#c9d6df', '#efe0b8', '#b7c7a3', '#d7a98c', '#e9e2d2'],
};

export const pick = <T,>(list: readonly T[], r: Rand): T => list[Math.floor(r() * list.length)];

/** 여러 층짜리 상가 건물 */
export function shophouse(k: Kit, w: number, r: Rand, th: boolean, floors = 2 + Math.floor(r() * 4)) {
  const d = 8;
  const FLOOR = 3.1;
  const h = 3.5 + (floors - 1) * FLOOR;
  const wall = pick(WALLS[th ? 'th' : 'jp'], r);
  const accent = pick(SIGN_COLORS, r);
  const inner = w - 0.16;

  k.box(0, 0, -d / 2, inner, h, d, wall);
  k.box(0, h, -d / 2, inner + 0.12, 0.5, d + 0.12, wall);
  k.box(0, h + 0.1, -d / 2 - 0.1, inner - 0.5, 0.45, d - 0.5, '#6d7077');

  // 1층 가게
  const shopW = inner - 0.9;
  const open = r() < 0.75;
  k.box(0, 0, 0, shopW + 0.3, 3.0, 0.12, '#33373f');
  if (open) {
    k.box(0, 0.12, 0.04, shopW, 2.6, 0.1, k.lit ? '#ffdca0' : '#7d98a6', k.lit ? 'glow' : 'solid');
    const panes = Math.max(2, Math.round(shopW / 1.5));
    for (let i = 0; i <= panes; i++) k.box(-shopW / 2 + (shopW / panes) * i, 0, 0.1, 0.07, 2.75, 0.08, '#2b2f37');
    k.box(0, 0, 0.1, shopW, 0.35, 0.1, '#4b4039');
    k.box(0, 2.05, 0.1, shopW, 0.07, 0.08, '#2b2f37');
    k.lamp(0, 2.2, 1.1, '#ffc98a', 0.8, 0);
  } else {
    for (let y = 0.1; y < 2.7; y += 0.3) k.box(0, y, 0.06, shopW, 0.26, 0.08, y % 0.6 < 0.3 ? '#8d959c' : '#7f878e');
  }
  const word = pick(WORDS[th ? 'th' : 'jp'], r);
  k.sign(word, 0, 3.12, 0.16, Math.min(shopW, 4.4), 0.72, { bg: accent });
  if (r() < 0.6) {
    const stripes = Math.round(shopW / 0.6);
    for (let i = 0; i < stripes; i++) {
      k.box(-shopW / 2 + (shopW / stripes) * (i + 0.5), 2.5, 0.62, shopW / stripes, 0.07, 1.25, i % 2 ? '#f4efe4' : accent, 'solid', [0.32, 0, 0]);
    }
  }

  // 위층 창문
  const cols = Math.max(2, Math.floor(inner / 2.1));
  const balcony = r() < 0.45;
  for (let f = 1; f < floors; f++) {
    const y = 3.5 + (f - 1) * FLOOR + 1;
    k.box(0, y - 1.02, 0.03, inner, 0.14, 0.16, '#6f6a63');
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * (inner / cols);
      const on = r() < k.palette.windowRate;
      k.window(x, y, 0.02, Math.min(1.35, inner / cols - 0.5), 1.45, on, r() < 0.8 ? '#ffd48a' : '#cfe6ff');
      if (th) {
        const sw = Math.min(1.35, inner / cols - 0.5);
        for (const s of [-1, 1]) k.box(x + s * (sw / 2 + 0.22), y, 0.08, 0.34, 1.45, 0.06, accent);
      }
      if (r() < 0.28) {
        k.box(x + 0.2, y - 0.85, 0.35, 0.85, 0.6, 0.4, '#d9dcdc');
        k.cyl(x + 0.2, y - 0.8, 0.56, 0.22, 0.22, 0.02, '#8b9194', 10);
      }
    }
    if (balcony) {
      k.box(0, y - 1.0, 0.5, inner - 0.4, 0.12, 1, '#b8b2a6');
      k.box(0, y - 0.1, 0.97, inner - 0.4, 0.06, 0.06, '#3c4048');
      for (let x = -inner / 2 + 0.4; x < inner / 2 - 0.2; x += 0.5) k.box(x, y - 0.9, 0.97, 0.04, 0.8, 0.04, '#3c4048');
    }
  }

  // 길 쪽으로 튀어나온 간판
  if (r() < 0.72 && floors > 2) {
    const side = r() < 0.5 ? -1 : 1;
    const text = pick(WORDS[th ? 'th' : 'jp'], r);
    const color = pick(SIGN_COLORS, r);
    const x = side * (inner / 2 - 0.35);
    if (th) {
      k.sign(text, x, 6.15, 0.95, 1.7, 0.75, { bg: color, both: true }, Math.PI / 2);
    } else {
      const len = [...text].length * 0.82 + 0.3;
      k.sign(text, x, 5.45 + len / 2, 0.62, 0.95, len, { bg: color, stacked: true, both: true }, Math.PI / 2);
    }
    k.lamp(x, 4.6, 1.1, color, 0.5, 0);
  }

  // 옥상
  if (r() < 0.5) {
    k.cyl(-inner * 0.22, h + 0.5, -d * 0.55, 0.8, 0.8, 1.5, '#c9ced0', 12);
    k.cyl(-inner * 0.22, h + 2, -d * 0.55, 0.1, 0.85, 0.35, '#b4babd', 12);
  } else if (r() < 0.5) {
    k.box(inner * 0.2, h + 0.5, -d * 0.5, 2, 1.3, 2, '#9aa0a4');
  }
  if (r() < 0.5) {
    k.beam([inner * 0.3, h + 0.5, -2], [inner * 0.3, h + 3, -2], 0.06, '#444950');
    for (const y of [1.6, 2.1, 2.6]) k.beam([inner * 0.3 - 0.5, h + y, -2], [inner * 0.3 + 0.5, h + y, -2], 0.04, '#444950');
  }
}

/** 골목의 2층 목조 가옥 */
export function woodHouse(k: Kit, w: number, r: Rand, th: boolean) {
  const inner = w - 0.1;
  const h = 5.2 + r() * 0.8;
  const d = 6;
  const wood = pick(['#5d4030', '#6d4a36', '#4c362c', '#7a5840', '#594a40'], r);
  const plaster = th ? pick(['#d9c3a0', '#a9bfae', '#d3a58e'], r) : pick(['#d8cdb8', '#c3b299', '#7d6350'], r);

  k.box(0, 0, -d / 2, inner, h, d, wood);
  k.box(0, 3.1, -0.1, inner - 0.2, h - 3.3, 0.24, plaster);
  // 처마와 지붕
  k.box(0, 2.72, 0.35, inner, 0.1, 0.95, '#3d4047', 'solid', [0.24, 0, 0]);
  k.gable(0, h, -d / 2, inner + 0.3, 1.7, d + 1.1, th ? '#9a5a3c' : '#454a54');

  const open = r() < 0.8;
  const dw = inner - 0.7;
  k.box(0, 0, 0.02, dw, 2.4, 0.08, open && k.lit ? '#ffc97e' : '#b9a482', open && k.lit ? 'glow' : 'solid');
  for (let x = -dw / 2; x <= dw / 2 + 0.01; x += dw / Math.max(6, Math.round(dw / 0.32))) k.box(x, 0, 0.08, 0.045, 2.4, 0.05, '#3c2a20');
  for (const y of [0.02, 0.7, 2.36]) k.box(0, y, 0.09, dw, 0.07, 0.06, '#3c2a20');
  if (open) {
    k.lamp(0, 1.6, 0.9, '#ffb066', 0.7, 0);
    const color = pick(['#23324f', '#8c2f26', '#e9e0cf', '#2f5d50'], r);
    const strips = 4;
    for (let i = 0; i < strips; i++) k.box(-0.75 + i * 0.5, 1.75, 0.2, 0.47, 0.62, 0.03, color);
  }
  if (r() < 0.75) k.lantern(inner * 0.36, 2.15, 0.62, 0.24, '#d94a2e');
  if (r() < 0.55) {
    const word = pick(WORDS[th ? 'th' : 'jp'].filter((t) => [...t].length <= (th ? 12 : 3)), r);
    if (th) k.sign(word, -inner * 0.3, 3.5, 0.5, 1.1, 0.5, { bg: '#efe3c8', fg: '#3a2417', both: true }, Math.PI / 2);
    else k.sign(word, -inner * 0.36, 3.5, 0.42, 0.5, [...word].length * 0.5 + 0.2, { bg: '#efe3c8', fg: '#3a2417', stacked: true, both: true }, Math.PI / 2);
  }
  // 2층 창
  for (const x of [-inner * 0.24, inner * 0.24]) {
    const on = r() < k.palette.windowRate;
    k.window(x, 3.65, 0.04, Math.min(1.3, inner * 0.34), 1, on);
    for (let i = -2; i <= 2; i++) k.box(x + i * 0.22, 3.6, 0.2, 0.04, 0.6, 0.04, '#3c2a20');
  }
  // 문 앞 살림살이
  const stuff = r();
  if (stuff < 0.4) {
    for (let i = 0; i < 3; i++) {
      const x = -inner * 0.38 + i * 0.42;
      k.cyl(x, 0, 0.3, 0.17, 0.13, 0.3, pick(['#a7583a', '#5f6b72', '#c9b79a'], r), 8);
      k.ball(x, 0.48, 0.3, 0.24, '#4c8a52', [1, 1.1, 1], 'solid', true);
    }
  } else if (stuff < 0.65) {
    k.box(inner * 0.3, 0, 0.35, 0.5, 0.32, 0.4, '#e0b52e');
    k.box(inner * 0.3, 0.34, 0.35, 0.5, 0.32, 0.4, '#c8402e');
  }
}

/** 유리 고층 빌딩. 시선이 닿는 아래쪽만 자세하다. */
export function tower(k: Kit, w: number, r: Rand, h = 30 + r() * 34) {
  const inner = w - 0.8;
  const d = 12;
  const glass = k.lit ? pick(['#1f2c4e', '#26365c', '#2b3247'], r) : pick(['#7fa9c2', '#8db7c9', '#9db4c4', '#6f94ad'], r);
  const frame = pick(['#dfe4e7', '#9aa5ad', '#59636d', '#c8bfae'], r);
  k.box(0, 0, -d / 2 - 0.4, inner, h, d, glass);
  const floors = Math.floor((h - 5) / 3);
  const cols = Math.max(3, Math.round(inner / 1.7));
  for (let f = 0; f <= floors; f++) k.box(0, 4.6 + f * 3, -0.36, inner + 0.1, 0.5, 0.2, frame);
  for (let c = 0; c <= cols; c++) k.box(-inner / 2 + (inner / cols) * c, 4.6, -0.36, 0.16, floors * 3, 0.22, frame);
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      if (r() < k.palette.windowRate * 0.8) {
        k.box(-inner / 2 + (inner / cols) * (c + 0.5), 5.2 + f * 3, -0.4, inner / cols - 0.3, 2.3, 0.08, k.lit ? pick(['#ffdf9e', '#ffe9c4', '#d5e8ff'], r) : '#c4dde8', k.lit ? 'glow' : 'solid');
      }
    }
  }
  // 로비
  k.box(0, 0, -0.3, inner - 0.6, 4, 0.2, k.lit ? '#ffe6b8' : '#a8c6d3', k.lit ? 'glow' : 'solid');
  for (let c = 0; c <= 4; c++) k.box(-inner / 2 + 0.4 + ((inner - 0.8) / 4) * c, 0, 0, 0.5, 4.6, 0.5, frame);
  k.box(0, 4.1, 0.6, inner * 0.3, 0.35, 2, frame); // 나무와 부딪히지 않게 현관 위에만
  k.lamp(0, 3.2, 1.2, '#ffe0b0', 0.8, 0);
  k.box(0, h, -d / 2, inner * 0.6, 2.2, d * 0.5, frame);
  if (k.lit) k.lamp(0, h + 3, -d / 2, '#ff4a3a', 0.1, 3);
}

/** 멀리 깔리는 도시. 정면 창은 작은 빛점으로만 찍는다. */
export function farCity(k: Kit, r: Rand, cx: number, cz: number, inner: number, outer: number, count: number, tall: number, keep: (x: number, z: number) => boolean) {
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const dist = inner + Math.sqrt(r()) * (outer - inner);
    const x = cx + Math.cos(a) * dist;
    const z = cz + Math.sin(a) * dist;
    if (!keep(x, z)) continue;
    const w = 9 + r() * 12;
    const h = (0.35 + r() * r() * 1.4) * tall;
    const color = k.lit ? pick(['#232d4c', '#2b3557', '#1e2743'], r) : pick(['#b9c9d4', '#a6bac8', '#cbd3d6', '#b7b3aa', '#93a9ba'], r);
    const ry = Math.atan2(cx - x, cz - z);
    k.at(x, 0, z, ry, () => {
      k.box(0, 0, 0, w, h, w, color);
      const rows = Math.floor(h / 3.4);
      for (let f = 1; f < rows; f++) {
        for (let c = 0; c < 4; c++) {
          if (r() < (k.lit ? 0.42 : 0.5)) k.box((c - 1.5) * (w / 4.4), f * 3.4, w / 2, w / 7, 1.7, 0.12, k.lit ? pick(['#ffd78f', '#ffe9bd', '#bcd4ff'], r) : '#7f9db0', k.lit ? 'glow' : 'solid');
        }
      }
    });
  }
}

export function vending(k: Kit, x: number, z: number, ry: number, color: string) {
  k.at(x, 0, z, ry, () => {
    k.box(0, 0, 0, 0.95, 1.85, 0.7, color);
    k.box(0, 0.85, 0.36, 0.8, 0.85, 0.04, k.lit ? '#fff6dc' : '#dfe8ea', k.lit ? 'glow' : 'solid');
    for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) k.box(-0.3 + i * 0.15, 0.95 + row * 0.38, 0.4, 0.09, 0.22, 0.04, ['#d94a2e', '#2d7f5b', '#f0b429', '#3f7fd0', '#7a4a35'][(i + row) % 5]);
    k.box(0, 0.25, 0.36, 0.6, 0.2, 0.04, '#1c1f26');
    k.lamp(0, 1.3, 0.9, '#f3ecd8', 0.35, 0);
  });
}

export function streetLamp(k: Kit, x: number, z: number, toward: 1 | -1) {
  k.cyl(x, 0, z, 0.06, 0.1, 5, '#3b414b', 8);
  k.beam([x, 4.95, z], [x + toward * 1.1, 5.2, z], 0.08, '#3b414b');
  k.box(x + toward * 1.2, 5.08, z, 0.6, 0.12, 0.28, k.lit ? '#ffe9bd' : '#dfe3e4', k.lit ? 'glow' : 'solid');
  k.lamp(x + toward * 1.2, 4.9, z, '#ffd9a0', 1, 3.4);
}

export function bench(k: Kit, x: number, z: number, ry: number) {
  k.at(x, 0, z, ry, () => {
    for (const dx of [-0.75, 0.75]) k.box(dx, 0, 0, 0.1, 0.45, 0.5, '#3b414b');
    for (const dz of [-0.17, 0, 0.17]) k.box(0, 0.45, dz, 1.9, 0.06, 0.14, '#b07a4a');
    for (const y of [0.68, 0.86]) k.box(0, y, -0.27, 1.9, 0.12, 0.05, '#b07a4a');
  });
}

export function tuktuk(k: Kit, x: number, z: number, ry: number, color = '#1f6fb5') {
  k.at(x, 0, z, ry, () => {
    k.box(0, 0.35, -0.3, 1.3, 0.55, 1.7, color);
    k.box(0, 0.35, 0.9, 0.8, 0.6, 0.8, color);
    k.box(0, 0.9, -0.75, 1.2, 0.6, 0.25, '#b0343a');
    for (const [dx, dz] of [[-0.58, -1.05], [0.58, -1.05], [-0.45, 0.8], [0.45, 0.8]]) k.box(dx, 0.9, dz, 0.06, 1, 0.06, '#e6e1d4');
    k.box(0, 1.88, -0.15, 1.4, 0.1, 2.3, '#f0b429');
    k.box(0, 1.98, -0.15, 1.1, 0.08, 2, color);
    for (const [dx, dz] of [[-0.6, -0.75], [0.6, -0.75], [0, 1.15]]) k.bar(dx, 0.28, dz, 0.28, 0.16, 'x', '#15171c', 12);
    k.ball(0, 0.85, 1.32, 0.12, k.lit ? '#fff0c0' : '#e8eaea', [1, 1, 1], k.lit ? 'glow' : 'solid');
  });
}

export function car(k: Kit, x: number, z: number, ry: number, color: string, taxi = false) {
  k.at(x, 0, z, ry, () => {
    k.box(0, 0.32, 0, 1.75, 0.6, 4.2, color);
    k.box(0, 0.92, -0.2, 1.5, 0.56, 2.1, '#26313c');
    k.box(0, 1.46, -0.2, 1.46, 0.07, 1.9, color);
    for (const [dx, dz] of [[-0.82, 1.25], [0.82, 1.25], [-0.82, -1.3], [0.82, -1.3]]) k.bar(dx, 0.34, dz, 0.34, 0.22, 'x', '#15171c', 14);
    for (const dx of [-0.6, 0.6]) {
      k.box(dx, 0.6, 2.11, 0.34, 0.16, 0.04, k.lit ? '#fff3cf' : '#eef1f1', k.lit ? 'glow' : 'solid');
      k.box(dx, 0.6, -2.11, 0.34, 0.14, 0.04, '#d8352a', k.lit ? 'glow' : 'solid');
    }
    if (taxi) k.sign('TAXI', 0, 1.68, -0.2, 0.75, 0.24, { bg: '#ffc61a', fg: '#11141b', both: true, bright: true });
  });
}

export function bus(k: Kit, x: number, z: number, ry: number, stripe: string) {
  k.at(x, 0, z, ry, () => {
    k.box(0, 0.4, 0, 2.5, 2.7, 10.5, '#f4f6f7');
    k.box(0, 0.9, 0, 2.54, 0.4, 10.54, stripe);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(s * 1.26, 1.6, -4 + i * 1.55, 0.04, 1.05, 1.3, k.lit ? '#ffe7ae' : '#3f5a6c', k.lit ? 'glow' : 'solid');
    k.box(0, 1.35, 5.26, 2.2, 1.4, 0.04, k.lit ? '#cfe0ee' : '#3f5a6c');
    for (const s of [-1, 1]) for (const dz of [-3.3, 3.5]) k.bar(s * 1.15, 0.5, dz, 0.5, 0.35, 'x', '#15171c', 16);
    k.box(0, 3.1, 0, 2.3, 0.12, 10, '#dfe4e6');
  });
}
