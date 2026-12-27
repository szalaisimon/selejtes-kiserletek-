/** Kör vagy téglalap alaprajzú, függőleges falú tömb. A teteje járható, az oldala fal. */
export type Block = {
  /** A járható felső lap magassága. */
  top: number;
  /** Vastagság lefelé. */
  height: number;
  /** Futószalag: ennyivel sodorja, ami rajta áll. */
  flow?: { x: number; z: number };
} & ({ shape: 'disc'; x: number; z: number; r: number } | { shape: 'box'; x: number; z: number; w: number; d: number }
  /** Csúcsával a kamera felé néző szabályos hatszög, `r` a csúcsok távolsága. */
  | { shape: 'hex'; x: number; z: number; r: number });

export interface Level {
  blocks: Block[];
  /** Ez alá esve a test kiesett. */
  killY: number;
}

export function contains(b: Block, x: number, z: number): boolean {
  if (b.shape === 'hex') {
    const dx = Math.abs(x - b.x), dz = Math.abs(z - b.z), inner = (b.r * Math.sqrt(3)) / 2;
    return dx <= inner && dx / Math.sqrt(3) + dz <= b.r;
  }
  return b.shape === 'disc'
    ? Math.hypot(x - b.x, z - b.z) <= b.r
    : Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2;
}

/** A legmagasabb tömb, amelynek a teteje legfeljebb `maxTop` magasan van a pont alatt. */
export function groundAt(level: Level, x: number, z: number, maxTop: number): Block | null {
  let best: Block | null = null;
  for (const b of level.blocks) {
    if (b.top <= maxTop && (!best || b.top > best.top) && contains(b, x, z)) best = b;
  }
  return best;
}

/** Vízszintes kitolás a falból: egységnyi irány és mélység, vagy null, ha nem ér hozzá. */
export function wallPush(b: Block, x: number, z: number, r: number): { nx: number; nz: number; depth: number } | null {
  if (b.shape !== 'box') { // A hatszög oldalfala körként is elég pontos.
    const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), depth = b.r + r - d;
    if (depth <= 0) return null;
    return d > 1e-9 ? { nx: dx / d, nz: dz / d, depth } : { nx: 1, nz: 0, depth };
  }
  const hw = b.w / 2, hd = b.d / 2, dx = x - b.x, dz = z - b.z;
  const cx = Math.max(-hw, Math.min(hw, dx)), cz = Math.max(-hd, Math.min(hd, dz));
  const ox = dx - cx, oz = dz - cz, d = Math.hypot(ox, oz);
  if (d > 1e-9) return d < r ? { nx: ox / d, nz: oz / d, depth: r - d } : null;
  // A középpont a tömbön belül van: a legközelebbi oldalon át megy ki.
  const toX = hw - Math.abs(dx), toZ = hd - Math.abs(dz);
  return toX < toZ
    ? { nx: dx < 0 ? -1 : 1, nz: 0, depth: toX + r }
    : { nx: 0, nz: dz < 0 ? -1 : 1, depth: toZ + r };
}
