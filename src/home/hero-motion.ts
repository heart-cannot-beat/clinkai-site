// 首屏「一摞」的动法（M-02，#62 补了透视和黑点）：只有数和公式，不碰页面。
// 时间安排和算法照小样 design/motion/hero-prototype/index.html（frame() 里那一段），
// 尺寸换算到静态帧 design/screens/01-hero.html 上：静态帧就是「炸开」那一刻，炸开后的样子要和它对上
// （动效版多一层透视，静态帧没有）。
// 画面怎么用这些数在 hero-stage.ts，排程在 01-hero.scene.ts。
import { HERO_BOARD } from '../media/hero';

/** 进度怎么分段（design/motion.md「01 首屏：一摞」）：0 → 0.1 炸开，0.1 → 0.9 平分六层，0.9 → 1 合成一块 */
export const EXPLODE_END = 0.1;
export const COLLAPSE_START = 0.9;
export const LAYER_COUNT = 6;

/**
 * 静态帧（炸开的那一刻）：280×280 的板，整摞 rotateX(58deg) rotateZ(-42deg) scale(1.36)，
 * 没有透视；六块板沿 Z 轴排开，层间距 72；整摞的中心在画布的 (720, 410)。
 * 这几个数和 HeroScreen.astro 里 .stack、.slab 的样式是同一套。
 */
export const STILL = {
  size: HERO_BOARD.size,
  scale: HERO_BOARD.scale,
  rotateX: 58,
  rotateZ: -42,
  gap: 72,
  center: { x: 720, y: 410 },
} as const;

/** 小样里的数，单位是小样自己的板（300×300，炸开时层间距 58） */
const PROTOTYPE = {
  size: 300,
  /** 1440×900 的窗口里，小样把整摞放大 1.12 倍（frame() 里的 base） */
  scale: 1.12,
  gapStacked: 14,
  gapExploded: 58,
  pull: { x: -24, y: 168, z: 46 },
  dropZ: 520,
  /** .scene 的 perspective */
  perspective: 2400,
  /** 黑点：46 像素，落下来之前在 420 高处；抽出某一层时挪到 (96, -96)、缩成 0.6 倍，比板高 2 */
  dot: { size: 46, dropZ: 420, ride: 96, rideScale: 0.6, above: 2 },
} as const;

/** 板面上的长度（X、Y）按板的边长换算：300 → 280 */
export const PLANE = STILL.size / PROTOTYPE.size;
/** 深度（Z）按炸开时的层间距换算：58 → 72（交接包说静态帧的层间距更大） */
const DEPTH = STILL.gap / PROTOTYPE.gapExploded;

export const MOTION = {
  /** 叠好时的层间距 */
  gapStacked: PROTOTYPE.gapStacked * DEPTH,
  /** 当前这一层被抽出来：往板面的左下挪、往上抬，放大 14% */
  pull: {
    x: PROTOTYPE.pull.x * PLANE,
    y: PROTOTYPE.pull.y * PLANE,
    z: PROTOTYPE.pull.z * DEPTH,
    scale: 0.14,
  },
  /** 合成一块时整摞再放大 1.35 倍 */
  collapseScale: 1.35,
  /** 进场：每块板从上方多高处落下 */
  dropZ: PROTOTYPE.dropZ * DEPTH,
  /** 进场的时间（秒）：0.25 秒后开始，每块晚 0.16 秒，各用 0.7 秒落下；落到 55% 时响一声 */
  intro: { delay: 0.25, stagger: 0.16, duration: 0.7, landAt: 0.55 },
  /** 鼠标视差：鼠标在窗口里的位置（-1 到 1）乘这个角度 */
  tilt: { x: 6, z: 8 },
  /** 一直在动的那一点：绕 Z 轴慢慢摆 ±3 度，整摞上下浮 ±6 像素 */
  sway: { degrees: 3, speed: 0.35 },
  float: { pixels: 6, speed: 1.1 },
  /** 跟随的快慢：每一帧（按 60 帧算）走完剩下距离的几分之几 */
  follow: { stack: 0.1, pull: 0.12 },
  /** 别的层被抽出来时，其余几块板变灰一点 */
  dimmed: 'saturate(.65) brightness(.96)',
  /**
   * 透视（#62）：小样是 2400px，那时整摞在屏幕上是 300 × 1.12 = 336 像素宽；
   * 静态帧的板在画布上是 280 × 1.36 ≈ 381 像素宽，按同样的远近比例换算成约 2720px。
   * 透视的中心是整摞的中心，和小样一样。静态帧没有透视。
   */
  perspective:
    (PROTOTYPE.perspective * STILL.size * STILL.scale) /
    (PROTOTYPE.size * PROTOTYPE.scale),
  /** 黑点（#62）：六块板落好以后最后落下来；跟着被抽出来的那一层走 */
  dot: {
    size: PROTOTYPE.dot.size * PLANE,
    dropZ: PROTOTYPE.dot.dropZ * DEPTH,
    /** 抽出某一层时挪到板的一角（板面上的 X、Y），缩成 0.6 倍 */
    ride: PROTOTYPE.dot.ride * PLANE,
    rideScale: PROTOTYPE.dot.rideScale,
    /** 比它所在那块板高一点 */
    above: PROTOTYPE.dot.above * DEPTH,
    /** 进场开始后 1.45 秒开始落，用 0.55 秒；落到 55% 时响一声，比板低一个八度 */
    intro: { delay: 1.45, duration: 0.55, landAt: 0.55 },
    clink: { pitch: 0.5, volume: 0.55 },
    /** 跟随的快慢（每一帧按 60 帧算） */
    follow: 0.14,
  },
  /**
   * 板上的东西（#62）：品牌、广告、达人、内容四块板每 2 秒换一次；品牌名先淡出，0.3 秒后换字换底色再淡入。
   * 达人板换人时往上滑，像刷短视频，每次滑 0.6 秒（#64，用户 12-01 定，小样里是淡入淡出）。
   */
  live: { tick: 2, brandSwap: 0.3, reelSlide: 0.6 },
} as const;

/** 每一层「叮」的音高（倍数），从下往上依次升高 */
export const LAYER_PITCHES = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2] as const;

export interface Point {
  x: number;
  y: number;
}

/** 整摞的姿态。和 CSS 的 translateY(lift) rotateX rotateZ scale(scale) 一一对应 */
export interface StackPose {
  rotateX: number;
  rotateZ: number;
  /** 层间距 */
  gap: number;
  scale: number;
  /** 上下浮动（像素，画布上的） */
  lift: number;
}

/** 一块板相对整摞的位置。和 CSS 的 translate3d(x, y, z) scale(scale) 一一对应 */
export interface PlatePose {
  x: number;
  y: number;
  z: number;
  scale: number;
}

export const STILL_POSE: StackPose = {
  rotateX: STILL.rotateX,
  rotateZ: STILL.rotateZ,
  gap: STILL.gap,
  scale: STILL.scale,
  lift: 0,
};

export const clamp01 = (value: number): number =>
  Math.min(1, Math.max(0, value));

const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;

export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

/** 落地时过一点再弹回来 */
export const backOut = (t: number): number => {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

/** 进度 p 时被抽出来的是哪一层（0 是 01 策略）；还没炸开或已经合成一块时是 -1 */
export function layerAt(progress: number): number {
  if (progress < EXPLODE_END || progress >= COLLAPSE_START) return -1;
  const span = COLLAPSE_START - EXPLODE_END;
  return Math.min(
    LAYER_COUNT - 1,
    Math.floor(((progress - EXPLODE_END) / span) * LAYER_COUNT),
  );
}

/** 点图例的某一行时滚到哪个进度：这一层那一段的正中间 */
export function legendProgress(layer: number): number {
  const span = COLLAPSE_START - EXPLODE_END;
  return EXPLODE_END + ((layer + 0.5) / LAYER_COUNT) * span;
}

/** 右下角的计数：「01 / 06」 */
export function counterText(layer: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(layer + 1)} / ${pad(LAYER_COUNT)}`;
}

/** 进场开始后 seconds 秒，第 index 块板落到哪了（0 到 1） */
export function introAt(seconds: number, index: number): number {
  const { delay, stagger, duration } = MOTION.intro;
  return clamp01((seconds - delay - index * stagger) / duration);
}

/**
 * 整摞这一刻该在的姿态（还没算跟随）。
 * pointer 是鼠标在窗口里的位置（-1 到 1），seconds 是场景建好以后过了多久。
 */
export function stackTarget(
  progress: number,
  pointer: Point,
  seconds: number,
): StackPose {
  const explode = easeOutCubic(clamp01(progress / EXPLODE_END));
  const collapse = easeOutCubic(
    clamp01((progress - COLLAPSE_START) / (1 - COLLAPSE_START)),
  );
  return {
    rotateX: lerp(STILL.rotateX, 0, collapse) + pointer.y * MOTION.tilt.x,
    rotateZ:
      lerp(STILL.rotateZ, 0, collapse) +
      pointer.x * MOTION.tilt.z +
      Math.sin(seconds * MOTION.sway.speed) * MOTION.sway.degrees,
    gap: lerp(lerp(MOTION.gapStacked, STILL.gap, explode), 0, collapse),
    scale: STILL.scale * lerp(1, MOTION.collapseScale, collapse),
    lift: Math.sin(seconds * MOTION.float.speed) * MOTION.float.pixels,
  };
}

/** 第 index 块板（0 在最下面）：pull 是抽出来多少（0 到 1），land 是进场落到哪了 */
export function platePose(
  index: number,
  gap: number,
  pull: number,
  land: number,
): PlatePose {
  return {
    x: pull * MOTION.pull.x,
    y: pull * MOTION.pull.y,
    z:
      (index - (LAYER_COUNT - 1) / 2) * gap +
      pull * MOTION.pull.z +
      (1 - land) * MOTION.dropZ,
    scale: 1 + pull * MOTION.pull.scale,
  };
}

/** 黑点相对整摞的位置。和 CSS 的 translate3d(x, y, z) translate(dx, dy) scale(scale) 一一对应 */
export interface DotPose {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  scale: number;
}

/**
 * 黑点该在哪（还没算跟随，也还没算进场时从上方落下来的那一段 MOTION.dot.dropZ）。
 * 照小样：停在 target 那块板上（没有哪一层被抽出来时是最上面那块），跟着它被抽出来的程度挪；
 * riding（有一层被抽出来）时缩小、挪到板的一角。
 */
export function dotTarget(
  target: number,
  gap: number,
  pull: number,
  riding: boolean,
): DotPose {
  const { dot } = MOTION;
  return {
    x: pull * MOTION.pull.x,
    y: pull * MOTION.pull.y,
    z:
      (target - (LAYER_COUNT - 1) / 2) * gap + pull * MOTION.pull.z + dot.above,
    dx: riding ? dot.ride : 0,
    dy: riding ? -dot.ride : 0,
    scale: riding ? dot.rideScale : 1,
  };
}

/** 进场开始后 seconds 秒，黑点落到哪了（0 到 1） */
export function dotIntroAt(seconds: number): number {
  const { delay, duration } = MOTION.dot.intro;
  return clamp01((seconds - delay) / duration);
}

/**
 * 跟随：current 往 target 走。perFrame 是按 60 帧算时每一帧走完的比例（小样的写法），
 * 这里换成按时间算，帧率高低走得一样快。
 */
export function approach(
  current: number,
  target: number,
  perFrame: number,
  seconds: number,
): number {
  return target + (current - target) * Math.pow(1 - perFrame, seconds * 60);
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

/** 整摞的变换。透视写在最前面，原点就是整摞的中心（transform-origin 默认居中），和小样把透视放在外层的效果一样 */
export function stackTransform(pose: StackPose): string {
  return `perspective(${round(MOTION.perspective)}px) translateY(${round(pose.lift)}px) rotateX(${round(pose.rotateX)}deg) rotateZ(${round(pose.rotateZ)}deg) scale(${round(pose.scale)})`;
}

export function plateTransform(pose: PlatePose): string {
  return `translate3d(${round(pose.x)}px, ${round(pose.y)}px, ${round(pose.z)}px) scale(${round(pose.scale)})`;
}

export function dotTransform(pose: DotPose): string {
  return `translate3d(${round(pose.x)}px, ${round(pose.y)}px, ${round(pose.z)}px) translate(${round(pose.dx)}px, ${round(pose.dy)}px) scale(${round(pose.scale)})`;
}
