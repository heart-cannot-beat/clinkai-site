// 版本墙进场的飞法（M-03 做的，原来是第 2 屏「铺满」的滚动动效；W-01 起是版本墙的进场）。
// 常量和公式照小样 design/motion/wall-prototype/index.html 原样搬过来（小样里的 render）：
// design/motion.md「02 版本墙：自己翻新」写明进场的飞法以这份小样为准，只把滚动进度换成时间。
// 这里只有数和公式，不碰页面：给一个进度 p，算出每张小图在哪、多透明、多糊，计数数到几。
// 时间怎么换成进度在 wall-renew-motion.ts，页面怎么改在 02-wall-renew.scene.ts。
//
// 每次播放都一样：出发顺序、起点的偏移、倾斜、朝镜头荡多远，都由小图的序号算出来（rnd），不用真随机。
// 序号是小样里的算法：除了母版以外的 39 张，按 design/wall/tiles.json 的顺序数（小样的 DOM 也是这个顺序，
// wall-motion.test.ts 会比对）。

/** 一张小图：设计稿 1440×900 画布上的位置和大小，加上计数要数的比例和语言 */
export interface WallMotionTile {
  left: number;
  top: number;
  width: number;
  height: number;
  /** 广告比例，数「种尺寸」 */
  ratio: string;
  /** 标题的语言，数「种语言」；没有标题的是 null，不算 */
  language: string | null;
  /** 中间最大的母版：一开始只有它 */
  keyVisual: boolean;
}

/** 一张飞出来的小图怎么飞。数都是出发前定好的 */
export interface WallFlight {
  /** 在小图列表里是第几张 */
  tile: number;
  /** 什么进度出发 */
  start: number;
  /** 起点相对落点的偏移（像素）：从母版中心出发，再错开一点 */
  fromX: number;
  fromY: number;
  /** 飞到一半朝镜头荡出多远（像素） */
  peak: number;
  /** 出发时的倾斜（度），落定时转正 */
  tiltX: number;
  tiltY: number;
  tiltZ: number;
}

/**
 * 墙画在哪块画面上（P-02）：桌面是 1440×900 的画布（中心 720、450，距离照小样）；
 * 手机是 390×844（中心 195、422），飞法照桌面，距离按手机画面缩：桌面的数 × 0.44
 * （design/motion.md「手机版 · 02 版本墙」）
 */
export interface WallGeometry {
  centerX: number;
  centerY: number;
  /** 距离（像素）乘几：起点错开多远、朝镜头荡多远、纵深多深、从多远开始糊 */
  distance: number;
}

export const WALL_DESKTOP: WallGeometry = {
  centerX: 720,
  centerY: 450,
  distance: 1,
};

export const WALL_PHONE: WallGeometry = {
  centerX: 195,
  centerY: 422,
  distance: 0.44,
};

export interface WallMotionPlan {
  tiles: readonly WallMotionTile[];
  /** 按哪块画面算的 */
  geometry: WallGeometry;
  /** 母版在小图列表里是第几张 */
  keyVisual: number;
  /** 母版一开始在屏幕正中：它要从落点挪多远 */
  keyVisualFromX: number;
  keyVisualFromY: number;
  /** 其余的小图，按出发的先后排好 */
  flights: readonly WallFlight[];
}

/** 母版这一帧的样子；null 是已经落在墙里的位置，和静态帧一样 */
export interface KeyVisualPose {
  x: number;
  y: number;
  scale: number;
}

/** 一张飞出来的小图这一帧的样子 */
export type FlightPose =
  | { state: 'hidden' }
  | { state: 'settled' }
  | {
      state: 'flying';
      x: number;
      y: number;
      z: number;
      tiltX: number;
      tiltY: number;
      tiltZ: number;
      scale: number;
      opacity: number;
      /** 景深模糊（像素）。0.4 以下算 0 */
      blur: number;
    };

export interface WallFrame {
  keyVisual: KeyVisualPose | null;
  /** 和 plan.flights 一一对应 */
  flights: FlightPose[];
  /** 计数块：已经露面的有几张、几种语言、几种尺寸（母版一开始就算在里面） */
  versions: number;
  languages: number;
  sizes: number;
}

// ---------- 小样里的常量 ----------

/** 画布中心：母版一开始在这里 */
/** 0 → 0.24：母版从屏幕正中、大 24% 缩回原大，挪到它在墙里的位置 */
const KEY_VISUAL_SETTLE = 0.24;
const KEY_VISUAL_START_SCALE = 1.24;
/** 第一张 0.10 出发，最后一张晚 0.52；越往后挨得越紧一点（0.92 次方） */
const LAUNCH_START = 0.1;
const LAUNCH_SPAN = 0.52;
const LAUNCH_CURVE = 0.92;
/** 每张用 0.30 的进度飞完。最后一张 0.62 出发，0.92 落定；0.92 → 1 停住 */
export const FLIGHT_DURATION = 0.3;
/** 出发顺序：按落点到母版中心的距离排，每张再随机多算 0 到 160px，近的先走 */
const ORDER_JITTER = 160;
/** 朝镜头荡多远：十分之三不荡，十分之三 90px，十分之二 240px，十分之二 520px */
const PEAKS = [0, 0, 0, 90, 90, 90, 240, 240, 520, 520] as const;
/** 起点在镜头后方 950px */
const DEPTH = 950;
/** 飞过这一段（s > 0.22）才算真正露面，计数加 1 */
const REVEAL = 0.22;
/** 离墙面超过 70px 开始糊，每 60px 糊 1px，最多 12px；0.4 以下不糊 */
const BLUR_FROM = 70;
const BLUR_PER = 60;
const BLUR_MAX = 12;
const BLUR_MIN = 0.4;
/** 起点的倾斜范围（度）和偏移范围（像素），以 0 为中心 */
const TILT_X = 46;
const TILT_Y = 84;
const TILT_Z = 18;
const SCATTER = 120;
/** 出发时缩到 0.6；飞过前五分之一的路就完全不透明 */
const START_SCALE = 0.6;
const FADE_IN = 5;

// ---------- 小样里的算法 ----------

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const inOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** 小样的 rnd(i)：同一个序号永远得到同一个 0 到 1 之间的数 */
export function rnd(index: number): number {
  const x = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const centerOf = (tile: WallMotionTile) =>
  [tile.left + tile.width / 2, tile.top + tile.height / 2] as const;

/** 出发前把每张怎么飞定下来 */
export function planWallMotion(
  tiles: readonly WallMotionTile[],
  geometry: WallGeometry = WALL_DESKTOP,
): WallMotionPlan {
  const d = geometry.distance;
  const keyVisuals = tiles.filter((tile) => tile.keyVisual);
  if (keyVisuals.length !== 1) {
    throw new Error(`版本墙里要正好有一张母版，现在有 ${keyVisuals.length} 张`);
  }
  const keyVisual = tiles.findIndex((tile) => tile.keyVisual);
  const [keyX, keyY] = centerOf(tiles[keyVisual]!);

  // i 是小样里的序号：除了母版，按顺序数
  const others = tiles.flatMap((tile, index) =>
    tile.keyVisual ? [] : [{ tile, index }],
  );
  const candidates = others.map(({ tile, index }, i) => {
    const [x, y] = centerOf(tile);
    return {
      i,
      index,
      x,
      y,
      order: Math.hypot(x - keyX, y - keyY) + rnd(i) * ORDER_JITTER * d,
    };
  });
  candidates.sort((a, b) => a.order - b.order);

  const last = Math.max(1, candidates.length - 1);
  const flights = candidates.map(({ i, index, x, y }, k) => ({
    tile: index,
    start: LAUNCH_START + LAUNCH_SPAN * Math.pow(k / last, LAUNCH_CURVE),
    fromX: keyX - x + (rnd(i + 3) - 0.5) * SCATTER * d,
    fromY: keyY - y + (rnd(i + 5) - 0.5) * SCATTER * d,
    peak: PEAKS[Math.floor(rnd(i + 50) * PEAKS.length)]! * d,
    tiltX: (rnd(i + 7) - 0.5) * TILT_X,
    tiltY: (rnd(i + 13) - 0.5) * TILT_Y,
    tiltZ: (rnd(i + 29) - 0.5) * TILT_Z,
  }));

  return {
    tiles,
    geometry,
    keyVisual,
    keyVisualFromX: geometry.centerX - keyX,
    keyVisualFromY: geometry.centerY - keyY,
    flights,
  };
}

/** 进度 p 时整面墙的样子 */
export function wallFrame(plan: WallMotionPlan, progress: number): WallFrame {
  const settle = inOutCubic(clamp(progress / KEY_VISUAL_SETTLE, 0, 1));
  const keyVisual =
    settle >= 1
      ? null
      : {
          x: lerp(plan.keyVisualFromX, 0, settle),
          y: lerp(plan.keyVisualFromY, 0, settle),
          scale: lerp(KEY_VISUAL_START_SCALE, 1, settle),
        };

  const mother = plan.tiles[plan.keyVisual]!;
  let versions = 1;
  const languages = new Set(mother.language === null ? [] : [mother.language]);
  const sizes = new Set([mother.ratio]);

  const flights = plan.flights.map((flight): FlightPose => {
    const s = clamp((progress - flight.start) / FLIGHT_DURATION, 0, 1);
    if (s <= 0) return { state: 'hidden' };

    if (s > REVEAL) {
      const tile = plan.tiles[flight.tile]!;
      versions += 1;
      if (tile.language !== null) languages.add(tile.language);
      sizes.add(tile.ratio);
    }
    if (s >= 1) return { state: 'settled' };

    // 一路减速（outCubic）；纵深是「从后方飞回墙面」加上「中途朝镜头荡一下」
    const e = outCubic(s);
    const d = plan.geometry.distance;
    const z =
      -DEPTH * d * (1 - e) +
      flight.peak * Math.sin(Math.PI * s) * (1 - s * 0.2);
    const blur = clamp(
      (Math.abs(z) - BLUR_FROM * d) / (BLUR_PER * d),
      0,
      BLUR_MAX,
    );
    return {
      state: 'flying',
      x: lerp(flight.fromX, 0, e),
      y: lerp(flight.fromY, 0, e),
      z,
      tiltX: flight.tiltX * (1 - e),
      tiltY: flight.tiltY * (1 - e),
      tiltZ: flight.tiltZ * (1 - e),
      scale: lerp(START_SCALE, 1, e),
      opacity: clamp(s * FADE_IN, 0, 1),
      blur: blur > BLUR_MIN ? blur : 0,
    };
  });

  return {
    keyVisual,
    flights,
    versions,
    languages: languages.size,
    sizes: sizes.size,
  };
}

/** 去掉浮点数尾巴上的零碎，写进样式里短一点 */
const num = (value: number) => String(Math.round(value * 1000) / 1000);

export function keyVisualTransform(pose: KeyVisualPose): string {
  return `translate3d(${num(pose.x)}px, ${num(pose.y)}px, 0) scale(${num(pose.scale)})`;
}

export function flightTransform(
  pose: Extract<FlightPose, { state: 'flying' }>,
): string {
  return (
    `translate3d(${num(pose.x)}px, ${num(pose.y)}px, ${num(pose.z)}px) ` +
    `rotateX(${num(pose.tiltX)}deg) rotateY(${num(pose.tiltY)}deg) ` +
    `rotateZ(${num(pose.tiltZ)}deg) scale(${num(pose.scale)})`
  );
}

/** 进度 0 时母版的样子。页面在 GSAP 下载完之前先用它摆好，不先闪一下静态帧 */
export function keyVisualStartTransform(plan: WallMotionPlan): string {
  const pose = wallFrame(plan, 0).keyVisual;
  if (!pose) throw new Error('进度 0 时母版应该还在屏幕正中');
  return keyVisualTransform(pose);
}
