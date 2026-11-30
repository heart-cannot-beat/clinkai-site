// 产品页第 3 屏星图的动法（M-09）：给定滚动进度、时间和鼠标，算出这一帧每样东西在哪、多大、多亮。
// 只有数和公式，不碰页面；把结果写到页面上的是 star-map-stage.ts。
// 公式照小样 design/motion/creators-prototype/index.html 的 render()，常量在 star-map.ts；
// star-map-motion.test.ts 把小样的脚本原样跑一遍，逐个进度和这里比。
// 进度 1、时间 0、鼠标不动时，算出来的就是静态帧（design/screens/page-products-creators.html）。
import {
  BRAND,
  CREATOR_MOTION,
  CREATORS,
  type CreatorStatus,
  MINOR_STAR_ORBITS,
  ORBIT_DRAW,
  ORBIT_SPEED,
  ORBIT_SQUASH,
  ORBIT_TILT,
  ORBITS,
} from './star-map';

// —— 小样里写在公式中的数 ——

/** 星空：0 → 0.22 从暗一半、缩到 0.9 推近到原大 */
const SKY_INTRO = 0.22;
const SKY_START = { opacity: 0.5, scale: 0.9 } as const;

/** 一圈画过一半时它的名字开始淡入，画到七成全亮 */
const NAME_FADE = [0.5, 0.7] as const;
/** 名字写在轨道 183 度那一点的左上方：右边缘离那一点 10px，顶边高出 9px */
const NAME_ANGLE = 183;
const NAME_OFFSET = { x: 10, y: 9 } as const;

/** 没写名字的小星：轨道画到它那里之后 0.01 开始出现，用 0.035 长出来 */
const MINOR_DELAY = 0.01;
const MINOR_GROW = 0.035;

/** 达人：用 0.05 弹出来；每到一圈，头像外面的小圈用 0.05 散开 */
const CREATOR_POP = 0.05;
const HALO_SPREAD = 0.05;

/** 达人在自己的位置上轻轻摆：正负 1.6 度，0.4 弧度每秒，四位各错开 1.7 弧度 */
const SWAY = { degrees: 1.6, speed: 0.4, phase: 1.7 } as const;

/** 四步都做完的那位：每 4.6 秒一个小点用 1.3 秒沿线回到品牌，品牌圆点接着用 0.4 个周期鼓到 1.09 */
const DELIVERY = { period: 4.6, travel: 1.3, bump: 0.4, swell: 0.09 } as const;

/** 鼠标：轨道面倾斜正负 2 度，压扁正负 0.035；两层星空反方向移，远的少、近的多 */
const POINTER_TILT = 2;
const POINTER_SQUASH = 0.035;
const SKY_PARALLAX = {
  far: { x: 7, y: 5 },
  near: { x: 16, y: 11 },
} as const;
/** 两层星空另外慢慢上下浮：远的 3px、近的 6px（小样里有，表格没写） */
const SKY_DRIFT = {
  far: { speed: 0.11, phase: 0, height: 3 },
  near: { speed: 0.13, phase: 1, height: 6 },
} as const;

/** 右下角「越靠近中间，合作走得越远」：0.44 → 0.5 淡入 */
const HINT_FADE = [0.44, 0.06] as const;

/** 达人走到第几步，状态是什么：出现时未知，到第 2 圈待确认，到第 3 圈已确认 */
const STATUS_BY_STAGE: readonly CreatorStatus[] = [
  'unknown',
  'wait',
  'ok',
  'ok',
];

// —— 缓动，照小样 ——

export const clamp01 = (value: number): number =>
  Math.min(1, Math.max(0, value));
const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;
/** 三次方缓入缓出 */
export const easeInOut = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
/** 三次方缓出 */
export const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
/** 弹出来：冲过头一点再回到 1 */
export const popOut = (t: number): number =>
  1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

// —— 轨道 ——

export type Point = readonly [x: number, y: number];

/** 轨道面：整体倾斜几度、压扁到几成。鼠标移动时跟着偏 */
export interface OrbitPlane {
  tilt: number;
  squash: number;
}

/** 鼠标的位置，-1 到 1（窗口左上是 -1, -1） */
export interface Pointer {
  x: number;
  y: number;
}

export const POINTER_AT_REST: Pointer = { x: 0, y: 0 };

export function orbitPlane(pointer: Pointer): OrbitPlane {
  return {
    tilt: ORBIT_TILT + POINTER_TILT * pointer.x,
    squash: ORBIT_SQUASH - POINTER_SQUASH * pointer.y,
  };
}

/** 第 orbit 圈（从外往里，1 是最外圈）的长半轴 */
export const orbitRadius = (orbit: number): number => ORBITS[orbit - 1]!.radius;

/** 轨道上角度 angle（度）的那一点在画布上的位置 */
export function orbitPoint(
  radius: number,
  angle: number,
  plane: OrbitPlane,
): Point {
  const t = (angle * Math.PI) / 180;
  const f = (plane.tilt * Math.PI) / 180;
  const x = radius * Math.cos(t);
  const y = radius * plane.squash * Math.sin(t);
  return [
    BRAND.x + x * Math.cos(f) - y * Math.sin(f),
    BRAND.y + x * Math.sin(f) + y * Math.cos(f),
  ];
}

/** 多近：轨道上靠画面下方的是 1，最上面是 0。近的大、亮 */
export const nearness = (angle: number): number =>
  (Math.sin((angle * Math.PI) / 180) + 1) / 2;

// —— 一帧 ——

export interface FrameInput {
  /** 滚动进度，0 到 1 */
  progress: number;
  /** 一直在动的那部分走了几秒 */
  time: number;
  /** 鼠标，已经缓过的位置 */
  pointer: Pointer;
  /**
   * 达人轻摆、星空上下浮的幅度，0 到 1。场景刚建好时从 0 升上来：
   * 静态帧里这两样都在 0 的位置，一上来就摆到半路会跳一下。
   */
  ambient: number;
}

export interface OrbitFrame {
  /** 短半轴 */
  ry: number;
  /** 画出来了多少，0 到 1 */
  drawn: number;
}

export interface OrbitNameFrame {
  /** 名字右边缘在画布上的 x */
  right: number;
  /** 名字顶边在画布上的 y */
  top: number;
  opacity: number;
}

export interface MinorStarFrame {
  /** 还没出现 */
  hidden: boolean;
  x: number;
  y: number;
  r: number;
  /** 点的不透明度：空心的是描边，实心的是填充 */
  alpha: number;
  /** 连回品牌的线画到哪 */
  lineEnd: Point;
  lineAlpha: number;
}

export interface CreatorFrame {
  /** 还没出现 */
  hidden: boolean;
  /** 头像的圆心 */
  x: number;
  y: number;
  /** 头像的直径（不算弹出来的那一下） */
  diameter: number;
  /** 弹出来的那一下：0 → 冲过 1 → 1 */
  pop: number;
  /** 账号名和状态那一块 */
  labelOpacity: number;
  /** 账号名的字号，远近不同 */
  handleSize: number;
  /** 那一块挨着头像的那一边的中点：在头像右边的是左边缘，在左边的是右边缘 */
  labelAnchor: Point;
  /** 走到第几步：0 是刚找到 */
  stage: number;
  status: CreatorStatus;
  /** 连回品牌的线画到哪 */
  linkEnd: Point;
  /** 每到一圈头像外面开的小圈 */
  halo: { r: number; opacity: number };
}

export interface SkyFrame {
  scale: number;
  opacity: number;
  /** 远、近两层星空各移多少 */
  far: Point;
  near: Point;
}

export interface StarMapFrame {
  plane: OrbitPlane;
  sky: SkyFrame;
  orbits: OrbitFrame[];
  names: OrbitNameFrame[];
  minorStars: MinorStarFrame[];
  creators: CreatorFrame[];
  /** 作品沿线回到品牌的小点；没有就是 null */
  delivery: { x: number; y: number; opacity: number } | null;
  /** 品牌圆点的半径（作品回来时鼓一下） */
  brandRadius: number;
  /** 「越靠近中间，合作走得越远」的不透明度 */
  hint: number;
}

/** 达人的账号名在头像右边还是左边：静态帧里给了 right 的在左边 */
export const labelSide = (index: number): 'right' | 'left' =>
  CREATORS[index]!.text.right === undefined ? 'right' : 'left';

/** 一圈轨道画到哪：0 到 1，还没缓过 */
function orbitDrawProgress(orbit: number, progress: number): number {
  const [start, end] = ORBIT_DRAW[orbit]!;
  return clamp01((progress - start) / (end - start));
}

/** 没写名字的小星什么时候出现：轨道画到它那个角度之后一点点 */
export function minorStarAppears(index: number): number {
  const [orbit, angle] = MINOR_STAR_ORBITS[index]!;
  const [start, end] = ORBIT_DRAW[orbit - 1]!;
  const turn = (((angle % 360) + 360) % 360) / 360;
  return start + (end - start) * turn + MINOR_DELAY;
}

function skyFrame(input: FrameInput): SkyFrame {
  const intro = easeOut(clamp01(input.progress / SKY_INTRO));
  const { pointer, time, ambient } = input;
  const layer = (
    parallax: { x: number; y: number },
    drift: { speed: number; phase: number; height: number },
  ): Point => [
    -pointer.x * parallax.x,
    -pointer.y * parallax.y +
      ambient * Math.sin(time * drift.speed + drift.phase) * drift.height,
  ];
  return {
    scale: lerp(SKY_START.scale, 1, intro),
    opacity: lerp(SKY_START.opacity, 1, intro),
    far: layer(SKY_PARALLAX.far, SKY_DRIFT.far),
    near: layer(SKY_PARALLAX.near, SKY_DRIFT.near),
  };
}

function minorStarFrame(
  index: number,
  input: FrameInput,
  plane: OrbitPlane,
): MinorStarFrame {
  const [orbit, start] = MINOR_STAR_ORBITS[index]!;
  const grow = clamp01((input.progress - minorStarAppears(index)) / MINOR_GROW);
  const angle = start + ORBIT_SPEED[orbit - 1]! * input.time;
  const [x, y] = orbitPoint(orbitRadius(orbit), angle, plane);
  const near = nearness(angle);
  const e = easeOut(grow);
  return {
    hidden: grow <= 0,
    x,
    y,
    r: (2.6 + 3.2 * near) * e,
    // 最外圈的是空心的，描边稍淡
    alpha: orbit === 1 ? 0.5 + 0.4 * near : 0.5 + 0.45 * near,
    lineEnd: [lerp(BRAND.x, x, e), lerp(BRAND.y, y, e)],
    lineAlpha: 0.09 + 0.09 * near,
  };
}

function creatorFrame(
  index: number,
  input: FrameInput,
  plane: OrbitPlane,
): CreatorFrame {
  const motion = CREATOR_MOTION[index]!;
  const { progress } = input;
  const shown = clamp01((progress - motion.appear) / CREATOR_POP);

  // 先停在出现的那一圈；每走完一段往里一圈，边走边沿轨道转
  const [firstOrbit, firstAngle] = motion.stops[0]!;
  let radius = orbitRadius(firstOrbit);
  let angle = firstAngle;
  let stage = 0;
  let arrived = motion.appear;
  motion.moves.forEach(([start, end], step) => {
    const u = clamp01((progress - start) / (end - start));
    if (u <= 0) return;
    const e = easeInOut(u);
    const [fromOrbit, fromAngle] = motion.stops[step]!;
    const [toOrbit, toAngle] = motion.stops[step + 1]!;
    radius = lerp(orbitRadius(fromOrbit), orbitRadius(toOrbit), e);
    angle = lerp(fromAngle, toAngle, e);
    if (u >= 1) {
      stage = step + 1;
      arrived = end;
    }
  });
  angle +=
    input.ambient *
    SWAY.degrees *
    Math.sin(input.time * SWAY.speed + index * SWAY.phase);

  const [x, y] = orbitPoint(radius, angle, plane);
  const near = nearness(angle);
  const diameter = 52 + 34 * near;
  const gap = diameter / 2 + 16;
  const reach = easeOut(shown);
  const halo = clamp01((progress - arrived) / HALO_SPREAD);

  return {
    hidden: shown <= 0,
    x,
    y,
    diameter,
    pop: popOut(shown),
    labelOpacity: clamp01((shown - 0.5) * 2),
    handleSize: 26 + 8 * near,
    labelAnchor: labelSide(index) === 'right' ? [x + gap, y] : [x - gap, y],
    stage,
    status: STATUS_BY_STAGE[stage]!,
    linkEnd: [lerp(BRAND.x, x, reach), lerp(BRAND.y, y, reach)],
    halo: {
      r: diameter / 2 + 4 + 26 * easeOut(halo),
      opacity:
        halo > 0 && halo < 1 && arrived > motion.appear ? 0.6 * (1 - halo) : 0,
    },
  };
}

export function starMapFrame(input: FrameInput): StarMapFrame {
  const plane = orbitPlane(input.pointer);

  const orbits: OrbitFrame[] = [];
  const names: OrbitNameFrame[] = [];
  ORBITS.forEach((orbit, index) => {
    const drawn = orbitDrawProgress(index, input.progress);
    orbits.push({ ry: orbit.radius * plane.squash, drawn: easeInOut(drawn) });
    const [x, y] = orbitPoint(orbit.radius, NAME_ANGLE, plane);
    names.push({
      right: x - NAME_OFFSET.x,
      top: y - NAME_OFFSET.y,
      opacity: clamp01((drawn - NAME_FADE[0]) / (NAME_FADE[1] - NAME_FADE[0])),
    });
  });

  const creators = CREATORS.map((_, index) =>
    creatorFrame(index, input, plane),
  );

  // 四步都做完的那位：作品沿线回到品牌，到了品牌圆点鼓一下
  const done = creators.find((creator) => creator.stage === 3);
  let delivery: StarMapFrame['delivery'] = null;
  let brandRadius = BRAND.r;
  if (done) {
    const u = (input.time % DELIVERY.period) / DELIVERY.travel;
    if (u < 1) {
      const e = u * u;
      delivery = {
        x: lerp(done.x, BRAND.x, e),
        y: lerp(done.y, BRAND.y, e),
        opacity: clamp01(u * 6),
      };
    } else if (u < 1 + DELIVERY.bump) {
      brandRadius *=
        1 + DELIVERY.swell * Math.sin(((u - 1) / DELIVERY.bump) * Math.PI);
    }
  }

  return {
    plane,
    sky: skyFrame(input),
    orbits,
    names,
    minorStars: MINOR_STAR_ORBITS.map((_, index) =>
      minorStarFrame(index, input, plane),
    ),
    creators,
    delivery,
    brandRadius,
    hint: clamp01((input.progress - HINT_FADE[0]) / HINT_FADE[1]),
  };
}

/** 落定后的那一帧，也就是静态帧：进度 1、时间 0、鼠标不动 */
export const SETTLED_FRAME: StarMapFrame = starMapFrame({
  progress: 1,
  time: 0,
  pointer: POINTER_AT_REST,
  ambient: 0,
});
