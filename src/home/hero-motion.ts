// 首屏「一摞」的动法（M-02，#62 补了透视和黑点，#66 去掉了板和黑点从上方落下来的进场）：只有数和公式，不碰页面。
// 时间安排和算法照小样 design/motion/hero-prototype/index.html（frame() 里那一段），
// 尺寸换算到静态帧 design/screens/01-hero.html 上：静态帧就是「炸开」那一刻，炸开后的样子要和它对上
// （动效版多一层透视，静态帧没有）。
// F-02（#114，12-15 用户定）：板跟着滚动连续抽出、推回（pullAt），整摞随滚动慢慢转（stackTurn），
// 照 design/motion.md「01 首屏：一摞」的「抽板跟着滚动」；小样里是到分界线才抽出下一块。
// 画面怎么用这些数在 hero-stage.ts，排程在 01-hero.scene.ts。
import { HERO_BOARD } from '../media/hero';
import { between, heroFit, shortness } from '../phone/short';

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
  /** .scene 的 perspective */
  perspective: 2400,
  /** 黑点：46 像素；抽出某一层时挪到 (96, -96)、缩成 0.6 倍，比板高 2 */
  dot: { size: 46, ride: 96, rideScale: 0.6, above: 2 },
} as const;

/** 板面上的长度（X、Y）按板的边长换算：300 → 280 */
export const PLANE = STILL.size / PROTOTYPE.size;
/** 深度（Z）按炸开时的层间距换算：58 → 72（交接包说静态帧的层间距更大） */
const DEPTH = STILL.gap / PROTOTYPE.gapExploded;

export const MOTION = {
  /** 叠好时的层间距 */
  gapStacked: PROTOTYPE.gapStacked * DEPTH,
  /** 抽到最多（1）时：往板面的左下挪、往上抬，放大 14%。抽多少按进度算（pullAt，F-02） */
  pull: {
    x: PROTOTYPE.pull.x * PLANE,
    y: PROTOTYPE.pull.y * PLANE,
    z: PROTOTYPE.pull.z * DEPTH,
    scale: 0.14,
  },
  /** 合成一块时整摞再放大 1.35 倍 */
  collapseScale: 1.35,
  /**
   * 进场（#66，用户 12-01 定）：不从上方飞下来。动效挂上去之前板是藏着的，
   * 挂上去以后整摞连同黑点在原地一起淡入，用 0.4 秒，不响。（小样是六块板依次落下、黑点最后落下。）
   */
  appear: { duration: 0.4 },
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
  /** 黑点（#62）：停在最上面那块板上，跟着被抽出来的那一层走 */
  dot: {
    size: PROTOTYPE.dot.size * PLANE,
    /** 抽出某一层时挪到板的一角（板面上的 X、Y），缩成 0.6 倍 */
    ride: PROTOTYPE.dot.ride * PLANE,
    rideScale: PROTOTYPE.dot.rideScale,
    /** 比它所在那块板高一点 */
    above: PROTOTYPE.dot.above * DEPTH,
    /** 跟随的快慢（每一帧按 60 帧算） */
    follow: 0.14,
  },
  /**
   * 板上的东西（#62）：品牌、广告、达人、内容四块板每 2 秒换一次；品牌名先淡出，0.3 秒后换字换底色再淡入。
   * 达人板换人时往上滑，像刷短视频，每次滑 0.6 秒（#64，用户 12-01 定，小样里是淡入淡出）。
   */
  live: { tick: 2, brandSwap: 0.3, reelSlide: 0.6 },
} as const;

/**
 * 抽板跟着滚动（F-02，#114；design/motion.md「01 首屏：一摞」里「抽板跟着滚动」）。
 * u 是进度在第 i 块板自己那一段里走到哪：0 是这一段开头的分界线，1 是结尾的分界线。
 * u 从 −0.3 到 0.3 抽出来，0.7 到 1.3 推回去：前一块推回和后一块抽出同时进行；
 * 抽出来以后先到 0.85，u 从 0.3 到 0.7 再挪到 1，中间那一截也不完全停。pullAt 照这几个数算
 */
export const SLIDE = {
  /** 抽出 = smooth((u + 0.3) ÷ 0.6) */
  out: { from: -0.3, span: 0.6 },
  /** 推回 = 1 − smooth((u − 0.7) ÷ 0.6) */
  back: { from: 0.7, span: 0.6 },
  /** 再乘 0.85 + 0.15 × clamp((u − 0.3) ÷ 0.4) */
  creep: { base: 0.85, from: 0.3, span: 0.4 },
} as const;

/** 整摞随滚动慢慢转（F-02）：0.1 到 0.9 之间一共多转 16 度，前后不变。stackTurn 算 */
export const STACK_TURN = 16;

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

/** motion.md 的 smooth(t) = 3t² − 2t³，t 先夹到 0 到 1 */
export const smooth = (t: number): number => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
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

/** 动效挂上去以后 seconds 秒，整摞连同黑点淡入到哪了（0 到 1，就是透明度） */
export function appearAt(seconds: number): number {
  return clamp01(seconds / MOTION.appear.duration);
}

/**
 * 进度 p 时第 index 块板想抽出多少（0 到 1，还没算跟随），F-02 照 motion.md「抽板跟着滚动」：
 * u = (p − 0.1) ÷ (0.8 ÷ 6) − i；程度 = min(抽出, 推回) × (0.85 + 0.15 × clamp((u − 0.3) ÷ 0.4))。
 * 图例、大字、计数、声音、变灰、黑点停在哪一层还是按 layerAt 在分界线上换
 */
export function pullAt(progress: number, index: number): number {
  const u =
    ((progress - EXPLODE_END) / (COLLAPSE_START - EXPLODE_END)) * LAYER_COUNT -
    index;
  const out = smooth((u - SLIDE.out.from) / SLIDE.out.span);
  const back = 1 - smooth((u - SLIDE.back.from) / SLIDE.back.span);
  const { creep } = SLIDE;
  return (
    Math.min(out, back) *
    (creep.base + (1 - creep.base) * clamp01((u - creep.from) / creep.span))
  );
}

/**
 * 整摞随滚动多转的角度（度，F-02）：(clamp((p − 0.1) ÷ 0.8) − 0.5) × 16，
 * 0.1 时 −8、0.9 时 +8，之前、之后不变。加在 stackTarget 的 rotateZ 上（hero-stage.ts）
 */
export function stackTurn(progress: number): number {
  const along = clamp01(
    (progress - EXPLODE_END) / (COLLAPSE_START - EXPLODE_END),
  );
  return (along - 0.5) * STACK_TURN;
}

/**
 * 整摞这一刻该在的姿态（还没算跟随）。
 * pointer 是鼠标在窗口里的位置（-1 到 1），seconds 是场景建好以后过了多久。
 * 不含随滚动多转的那一点（stackTurn，F-02）：hero-stage.ts 加在结果上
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

/**
 * 第 index 块板（0 在最下面）：pull 是抽出来多少（0 到 1）。
 * reach 是抽出来的程度再乘几（手机上抽出来的板不能超出屏幕左右两边，超出就按比例缩小，
 * 不改方向，phoneReach 算；桌面是 1）。挪的距离和放大一起缩：缩到 0 就和没抽出来的板一样大、在同一个地方
 */
export function platePose(
  index: number,
  gap: number,
  pull: number,
  reach = 1,
): PlatePose {
  return {
    x: pull * reach * MOTION.pull.x,
    y: pull * reach * MOTION.pull.y,
    z: (index - (LAYER_COUNT - 1) / 2) * gap + pull * reach * MOTION.pull.z,
    scale: 1 + pull * reach * MOTION.pull.scale,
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
 * 黑点该在哪（还没算跟随）。
 * 照小样：停在 target 那块板上（没有哪一层被抽出来时是最上面那块），跟着它被抽出来的程度挪；
 * riding（有一层被抽出来）时缩小、挪到板的一角。
 */
export function dotTarget(
  target: number,
  gap: number,
  pull: number,
  riding: boolean,
  reach = 1,
): DotPose {
  const { dot } = MOTION;
  return {
    x: pull * reach * MOTION.pull.x,
    y: pull * reach * MOTION.pull.y,
    z:
      (target - (LAYER_COUNT - 1) / 2) * gap +
      pull * reach * MOTION.pull.z +
      dot.above,
    dx: riding ? dot.ride : 0,
    dy: riding ? -dot.ride : 0,
    scale: riding ? dot.rideScale : 1,
  };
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

// ---------- 手机（P-02，design/motion.md「手机版 · 01 首屏」） ----------

/**
 * 手机上的一摞：桌面那一摞整体缩到 0.6 倍（--m-stack-scale），中心在屏幕正中。
 * 画布上的横坐标 x 在屏幕上是 屏幕宽 ÷ 2 + (x − 720) × 0.6。
 * 矮屏（P-02b，motion.md「手机版 · 矮屏」）上倍数在 0.47（664 高，--m-short-stack-scale）和 0.6 之间过渡，
 * 比 664 矮再乘 --short-k：phoneStackScale 算
 */
export const PHONE_STACK = { scale: 0.6, shortScale: 0.47 } as const;

/**
 * 屏高 height 时手机上那一摞缩到几倍（和 HeroScreen.astro 里 .stack-frame 的 --s 一样）。
 * 量不到高度（还没排版，是 0）时当成 844 那一帧
 */
export function phoneStackScale(height: number): number {
  if (height <= 0) return PHONE_STACK.scale;
  return (
    between(PHONE_STACK.scale, PHONE_STACK.shortScale, shortness(height)) *
    heroFit(height)
  );
}

/** 一块板的四个角在板自己的坐标里（板的左上角是原点） */
const PLATE_CORNERS = [
  [0, 0],
  [STILL.size, 0],
  [0, STILL.size],
  [STILL.size, STILL.size],
] as const;

const DEGREES = Math.PI / 180;

/**
 * 第 index 块板这一刻四个角在屏幕上的横坐标（手机上），照 CSS 的变换一步一步算：
 * 板的 translate3d + scale（绕板的中心）→ 整摞的 perspective、translateY、rotateX、rotateZ、scale（绕整摞的中心）
 * → 整摞的中心在画布的 (720, 410) → 手机上画布缩 0.6 倍、对着屏幕正中
 */
export function phonePlateXs(
  index: number,
  stack: StackPose,
  pull: number,
  reach: number,
  screenWidth: number,
  stackScale: number = PHONE_STACK.scale,
): number[] {
  const plate = platePose(index, stack.gap, pull, reach);
  const half = STILL.size / 2;
  const cosZ = Math.cos(stack.rotateZ * DEGREES);
  const sinZ = Math.sin(stack.rotateZ * DEGREES);
  const cosX = Math.cos(stack.rotateX * DEGREES);
  const sinX = Math.sin(stack.rotateX * DEGREES);
  return PLATE_CORNERS.map(([px, py]) => {
    // 板：绕板的中心缩放，再挪
    const x0 = plate.x + plate.scale * (px - half);
    const y0 = plate.y + plate.scale * (py - half);
    const z0 = plate.z;
    // 整摞：先缩放（scale() 是平面的缩放，不动远近），再 rotateZ、rotateX，再往下浮 lift，最后透视
    const x1 = stack.scale * x0;
    const y1 = stack.scale * y0;
    const z1 = z0;
    const x2 = cosZ * x1 - sinZ * y1;
    const y2 = sinZ * x1 + cosZ * y1;
    // rotateX 只改竖着的那一维和远近：横坐标只受远近（透视）的影响
    const z3 = sinX * y2 + cosX * z1;
    const w = 1 - z3 / MOTION.perspective;
    const canvasX = STILL.center.x + x2 / w;
    return screenWidth / 2 + (canvasX - STILL.center.x) * stackScale;
  });
}

/**
 * 手机上第 index 块板抽出来 pull 时，抽出的距离要乘几才不超出屏幕左右两边（1 是不用缩）。
 * 照 motion.md：超出就把抽出的距离按比例缩小，不改方向。没抽出来时本来就在屏幕里，不管
 */
export function phoneReach(
  index: number,
  stack: StackPose,
  pull: number,
  screenWidth: number,
  stackScale: number = PHONE_STACK.scale,
): number {
  if (pull <= 0) return 1;
  const fits = (reach: number) => {
    const xs = phonePlateXs(index, stack, pull, reach, screenWidth, stackScale);
    return Math.min(...xs) >= 0 && Math.max(...xs) <= screenWidth;
  };
  if (fits(1)) return 1;
  // 二分：在 0 到 1 之间找最大的那个，不超出；连 0（和没抽出来一样）都放不下（屏幕太窄）就不抽出
  let low = 0;
  let high = 1;
  if (!fits(low)) return 0;
  for (let step = 0; step < 16; step += 1) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}
