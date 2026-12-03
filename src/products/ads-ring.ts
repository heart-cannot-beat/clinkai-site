// 产品页第 2 屏（ClinkAI Ads）：七个不同的示例产品站成一圈（#56 改成每个产品作为一个整体）。
// design/motion.md「第 2 屏 ClinkAI Ads：一圈自己转」：先按「胜出的那张高 346px、中心在原点」把一叠排好，
// 再整体平移、缩放、调明暗。卡片和「胜出」标签的位置都相对这一叠自己的中心，照抄
// design/screens/page-products-ads.html。一圈七个位置的数（横坐标、高、亮度、模糊）只写在 RING_PLACES 一处，
// 静态帧（ProductsAdsScreen.astro）和动效（products-ads.scene.ts）都从它算。
// 七个品牌都是虚构的，图是 AI 生成的示例广告；哪一张「胜出」只是演示，这一屏不放任何结果数字。
// 这一屏只用广告图片和产品抠图，不放达人素材（design/assets/manifest.json 的 rules）。
import { between } from '../phone/short';

/** 卡片上的抠图：在卡片原尺寸里的位置和大小 */
export interface RingCutout {
  file: string;
  left: number;
  top: number;
  width: number;
  height: number;
  rotate?: number;
}

/** 一张示例广告。位置相对这一叠的中心（胜出那张高 346px 时） */
export interface RingCard {
  /** 外框的位置和大小 */
  left: number;
  top: number;
  width: number;
  height: number;
  /** 外框转的角度：只有后面的版本是歪的 */
  rotate?: number;
  /** 卡片按这个原尺寸（宽、高）排版，再整体缩放进外框 */
  base: readonly [number, number];
  scale: number;
  /** 底色：dark 是图片加载前的深色（默认），cream 是米色，orange 是示例品牌 Halfmile 的橙色 */
  tone?: 'dark' | 'cream' | 'orange';
  /** 卡片上的字用墨色。默认是米色 */
  inkText?: boolean;
  /** 铺满卡片的图，src/assets/img/ 里的文件名 */
  image?: string;
  cutout?: RingCutout;
  /** 左上角的品牌名 */
  label?: string;
  /** 大字标题，一项一行 */
  headline?: readonly string[];
}

export interface RingProduct {
  /** 虚构的示例品牌 */
  brand: string;
  /** 后面的两个版本：左边那张、右边那张（下面一层） */
  back: readonly [RingCard, RingCard];
  /** 最前面那张：这一轮「胜出」的版本（上面一层） */
  front: RingCard;
  /** 「胜出」标签的右上角（标签往左排，transform-origin 是右上角） */
  tag: { left: number; top: number };
}

// ---------- 一圈的七个位置（design/motion.md 的第一张表） ----------

/** 一个位置上一叠的样子 */
export interface RingPlace {
  /** 位置的值：-0.5 是左边屏幕外，0 到 6 从左到右，6.5 是右边屏幕外 */
  place: number;
  /** 这一叠的中心在画布上的横坐标 */
  x: number;
  /** 胜出那张的高 */
  height: number;
  brightness: number;
  /** 模糊（px） */
  blur: number;
}

export const RING_PLACES: readonly RingPlace[] = [
  { place: -0.5, x: -230, height: 140, brightness: 0.5, blur: 1.2 },
  { place: 0, x: 24, height: 172, brightness: 0.62, blur: 0.9 },
  { place: 1, x: 192, height: 226, brightness: 0.78, blur: 0.4 },
  { place: 2, x: 422, height: 284, brightness: 0.92, blur: 0 },
  { place: 3, x: 720, height: 346, brightness: 1, blur: 0 },
  { place: 4, x: 1018, height: 284, brightness: 0.92, blur: 0 },
  { place: 5, x: 1238, height: 226, brightness: 0.78, blur: 0.4 },
  { place: 6, x: 1398, height: 172, brightness: 0.62, blur: 0.9 },
  { place: 6.5, x: 1670, height: 140, brightness: 0.5, blur: 1.2 },
];

/** 中心的纵坐标一直是这个 */
export const RING_CENTER_Y = 548;
/** 正中间（位置 3）胜出那张的高；缩放倍数是「胜出那张的高 ÷ 346」 */
export const RING_WINNER_HEIGHT = 346;
/** 正中间的位置 */
export const RING_MIDDLE = 3;
/** 后面的版本在这一叠里再压暗到这么多，和整体的亮度相乘 */
export const RING_BACK_BRIGHTNESS = 0.55;

/** 停在中间、亮起来时，后面的两个版本各往外摊开一点 */
export const RING_FAN = {
  left: { x: -26, y: -10, rotate: -2 },
  right: { x: 26, y: -8, rotate: 2 },
} as const;

/** 「胜出」标签：别的位置上一直是 rest；停在中间、亮起来时变成 lit */
export const RING_TAG = {
  rest: { scale: 0.86, opacity: 0.82 },
  lit: { scale: 1.12, opacity: 1 },
} as const;

// 四种原尺寸：竖 4:5、方、横 3:2，还有两张更窄的竖图
const PORTRAIT = [224, 280] as const;
const SQUARE = [280, 280] as const;
const LANDSCAPE = [420, 280] as const;

// 每一叠里后面两张、最前面那张的摆法都一样：左边那张转 -8°，右边那张转 7°，胜出那张高 346
const left = (card: Omit<RingCard, 'top' | 'rotate'>): RingCard => ({
  ...card,
  top: -242,
  rotate: -8,
});
const right = (card: Omit<RingCard, 'top' | 'rotate'>): RingCard => ({
  ...card,
  top: -225,
  rotate: 7,
});
const front = (card: Omit<RingCard, 'top' | 'height' | 'scale'>): RingCard => ({
  ...card,
  top: -173,
  height: 346,
  scale: 1.2357,
});
const TAG_TOP = -159;

/**
 * 七个产品，从左到右就是静态帧里的位置 0 到 6，也是转起来以后轮到中间的顺序
 * （design/copy.md「第 2 屏」的表）
 */
export const RING_PRODUCTS: readonly RingProduct[] = [
  {
    brand: 'Nookbot',
    back: [
      left({
        left: -326,
        width: 341,
        height: 227,
        base: LANDSCAPE,
        scale: 0.8122,
        image: 'nook_packshot.jpg',
      }),
      right({
        left: 31,
        width: 249,
        height: 311,
        base: PORTRAIT,
        scale: 1.1121,
        image: 'nook_stripes.jpg',
      }),
    ],
    front: front({
      left: -260,
      width: 519,
      base: LANDSCAPE,
      image: 'nook_earring.jpg',
      label: 'NOOKBOT',
    }),
    tag: { left: 248, top: TAG_TOP },
  },
  {
    brand: 'Dawnroast',
    back: [
      left({
        left: -228,
        width: 249,
        height: 311,
        base: PORTRAIT,
        scale: 1.1121,
        image: 'dawn_alarm.jpg',
      }),
      right({
        left: -21,
        width: 249,
        height: 311,
        base: PORTRAIT,
        scale: 1.1121,
        tone: 'cream',
        inkText: true,
        cutout: {
          file: 'dawn_cut_bag.webp',
          left: 30,
          top: 46,
          width: 166,
          height: 190,
        },
      }),
    ],
    front: front({
      left: -173,
      width: 346,
      base: SQUARE,
      image: 'dawn_sun.jpg',
      label: 'DAWNROAST',
    }),
    tag: { left: 161, top: TAG_TOP },
  },
  {
    brand: 'Fieldcell',
    back: [
      left({
        left: -254,
        width: 341,
        height: 227,
        base: LANDSCAPE,
        scale: 0.8122,
        image: 'field_ooh.jpg',
      }),
      right({
        left: -56,
        width: 279,
        height: 279,
        base: SQUARE,
        scale: 0.9947,
        image: 'field_knoll.jpg',
      }),
    ],
    front: front({
      left: -138,
      width: 277,
      base: PORTRAIT,
      image: 'field_deer.jpg',
      label: 'FIELDCELL',
    }),
    tag: { left: 126, top: TAG_TOP },
  },
  {
    brand: 'Halfmile',
    back: [
      left({
        left: -228,
        width: 249,
        height: 311,
        base: PORTRAIT,
        scale: 1.1121,
        image: 'halfmile_dandelion.jpg',
      }),
      right({
        left: -35,
        width: 279,
        height: 279,
        base: SQUARE,
        scale: 0.9947,
        image: 'halfmile_puddle.jpg',
      }),
    ],
    front: front({
      left: -173,
      width: 346,
      base: SQUARE,
      tone: 'orange',
      inkText: true,
      headline: ['Land', 'softer.'],
      cutout: {
        file: 'halfmile_cut_shoe.webp',
        left: 8,
        top: 128,
        width: 296,
        height: 151,
        rotate: -8,
      },
    }),
    tag: { left: 161, top: TAG_TOP },
  },
  {
    brand: 'Acme Charge',
    back: [
      left({
        left: -254,
        width: 341,
        height: 227,
        base: LANDSCAPE,
        scale: 0.8122,
        image: 'acme_ooh.jpg',
      }),
      right({
        left: -88,
        width: 341,
        height: 227,
        base: LANDSCAPE,
        scale: 0.8122,
        image: 'acme_road.jpg',
      }),
    ],
    front: front({
      left: -138,
      width: 277,
      base: PORTRAIT,
      image: 'acme_moon.jpg',
      label: 'ACME CHARGE',
    }),
    tag: { left: 126, top: TAG_TOP },
  },
  {
    brand: 'Fernwell',
    back: [
      left({
        left: -194,
        width: 249,
        height: 311,
        base: PORTRAIT,
        scale: 1.1121,
        image: 'dew_dots.jpg',
      }),
      right({
        left: -18,
        width: 175,
        height: 311,
        base: [158, 280],
        scale: 1.1121,
        image: 'dew_shelf.jpg',
      }),
    ],
    // 品牌名和标题画在图里，不另外排字（design/copy.md）
    front: front({
      left: -115,
      width: 231,
      base: [187, 280],
      image: 'dew_ooh.jpg',
    }),
    tag: { left: 103, top: TAG_TOP },
  },
  {
    brand: 'Nibbl',
    back: [
      left({
        left: -222,
        width: 279,
        height: 279,
        base: SQUARE,
        scale: 0.9947,
        image: 'nibbl_tv.jpg',
      }),
      right({
        left: -42,
        width: 249,
        height: 311,
        base: PORTRAIT,
        scale: 1.1121,
        image: 'nibbl_packshot.jpg',
      }),
    ],
    front: front({
      left: -138,
      width: 277,
      base: PORTRAIT,
      image: 'nibbl_away.jpg',
      inkText: true,
      label: 'NIBBL',
    }),
    tag: { left: 126, top: TAG_TOP },
  },
];

// ---------- 位置 → 样子 ----------

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** 两个相邻位置之间按直线插值（小样里的 at） */
function interpolate(key: (place: RingPlace) => number, place: number) {
  let i = 1;
  while (i < RING_PLACES.length - 1 && place > RING_PLACES[i]!.place) i += 1;
  const a = RING_PLACES[i - 1]!;
  const b = RING_PLACES[i]!;
  const t = clamp((place - a.place) / (b.place - a.place), 0, 1);
  return key(a) + (key(b) - key(a)) * t;
}

/** 某个位置上一叠的样子：位置可以是小数（转到一半） */
export interface RingPose {
  x: number;
  /** 整体缩放 */
  scale: number;
  brightness: number;
  blur: number;
  /** 层级：离中间近的压在离中间远的上面 */
  z: number;
}

export function ringPose(place: number): RingPose {
  return {
    x: interpolate((p) => p.x, place),
    scale: interpolate((p) => p.height, place) / RING_WINNER_HEIGHT,
    brightness: interpolate((p) => p.brightness, place),
    blur: interpolate((p) => p.blur, place),
    z: Math.round(100 - Math.abs(place - RING_MIDDLE) * 10),
  };
}

/**
 * 一圈转了 turned 格（可以是小数）时，第 index 个产品在哪个位置。
 * 整圈往左挪：位置 0 的那个从左边出屏，同时从右边进来落到位置 6，
 * 所以位置落在 -0.5 到 6.5 之间（小样里的 p）
 */
export function ringPlaceOf(index: number, turned: number): number {
  const count = RING_PRODUCTS.length;
  const place = (((index - turned) % count) + count) % count;
  return place >= 6.5 ? place - count : place;
}

/** 转了 turned 格（取整）时停在正中间的是哪个产品 */
export function ringMiddleProduct(turned: number): number {
  const count = RING_PRODUCTS.length;
  return (((RING_MIDDLE + Math.round(turned)) % count) + count) % count;
}

/** 模糊变化不到这么多（px）就不改：模糊最贵，不必每帧重画（motion.md「实现上的提醒」） */
const BLUR_STEP = 0.1;

/** 一叠外层的样式。静态帧和动效用同一个写法（数字的位数照设计稿） */
export function ringStackStyle(pose: RingPose): {
  transform: string;
  filter: string;
  zIndex: string;
} {
  const blur = Math.round(pose.blur / BLUR_STEP) * BLUR_STEP;
  const filter = [
    pose.brightness < 0.995 ? `brightness(${pose.brightness.toFixed(3)})` : '',
    blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    transform: `translate(${pose.x.toFixed(1)}px,${RING_CENTER_Y}px) scale(${pose.scale.toFixed(4)})`,
    filter,
    zIndex: String(pose.z),
  };
}

/** 后面的版本摊开多少：0 是收着，1 是摊开（亮起来）。返回 transform，收着时是空的 */
export function ringFanTransform(
  side: 'left' | 'right',
  amount: number,
): string {
  if (amount === 0) return '';
  const fan = RING_FAN[side];
  const n = (value: number) => Math.round(value * amount * 100) / 100;
  return `translate(${n(fan.x)}px,${n(fan.y)}px) rotate(${n(fan.rotate)}deg)`;
}

/** 「胜出」标签：level 0 是平时，1 是亮起来（会冲过头一点，可以大于 1） */
export function ringTagStyle(
  scaleLevel: number,
  opacityLevel: number,
): { transform: string; opacity: string } {
  const { rest, lit } = RING_TAG;
  const scale = rest.scale + (lit.scale - rest.scale) * scaleLevel;
  const opacity = rest.opacity + (lit.opacity - rest.opacity) * opacityLevel;
  return {
    transform: `translateX(-100%) scale(${Math.round(scale * 1000) / 1000})`,
    opacity: String(Math.round(opacity * 1000) / 1000),
  };
}

// ---------- 手机（P-02，design/motion.md「手机版 · 产品页第 2 屏 ClinkAI Ads」） ----------

/**
 * 手机上那一圈：就是桌面那张表整体缩到 0.723 倍、中心挪到 (195, 430)：
 * 横坐标 = 195 + (桌面横坐标 − 720) × 0.723，高 = 桌面的高 × 0.723，亮度不变；手机上不加模糊。
 * 坐标是 390×844 画面上的像素。
 * 矮屏（P-02b，page-products-ads-664.html）：屏高 664 时是 0.6 倍、中心 (195, 340)、手滑 179px 转一格（short），
 * 664 到 844 之间过渡（u 是 src/phone/short.ts 的 shortness）
 */
export const RING_PHONE = {
  scale: 0.723,
  centerX: 195,
  centerY: 430,
  /** 桌面那一圈的中心横坐标 */
  desktopCenterX: 720,
  /** 手每移多少 px 转一格（桌面 298 × 0.723） */
  dragStep: 215,
  short: { scale: 0.6, centerY: 340, dragStep: 179 },
} as const;

/** 屏高在 u 处手每移多少 px 转一格 */
export function ringPhoneDragStep(u = 0): number {
  return between(RING_PHONE.dragStep, RING_PHONE.short.dragStep, u);
}

/** 手机静态帧里看得见的三个位置：2、3、4（其余在屏幕外） */
export const RING_PHONE_VISIBLE = [2, 3, 4] as const;

/** 手机上某个位置上一叠的样子（u 是矮屏上离 844 那一帧有多远） */
export function ringPhonePose(place: number, u = 0): RingPose {
  const pose = ringPose(place);
  const scale = between(RING_PHONE.scale, RING_PHONE.short.scale, u);
  return {
    x: RING_PHONE.centerX + (pose.x - RING_PHONE.desktopCenterX) * scale,
    scale: pose.scale * scale,
    brightness: pose.brightness,
    blur: 0,
    z: pose.z,
  };
}

/** 手机上一叠外层的样式（写法和桌面的 ringStackStyle 一样，纵坐标是 430，矮屏上往 340 过渡） */
export function ringPhoneStackStyle(
  pose: RingPose,
  u = 0,
): {
  transform: string;
  filter: string;
  zIndex: string;
} {
  const y = between(RING_PHONE.centerY, RING_PHONE.short.centerY, u);
  return {
    transform: `translate(${pose.x.toFixed(1)}px,${y}px) scale(${pose.scale.toFixed(4)})`,
    filter:
      pose.brightness < 0.995
        ? `brightness(${pose.brightness.toFixed(3)})`
        : '',
    zIndex: String(pose.z),
  };
}
