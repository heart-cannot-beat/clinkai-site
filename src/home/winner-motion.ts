// 第 3 屏「测试，和下一轮：一张」的动法（M-04）：design/motion.md 里这一屏的两张表格。没有小样；
// 三个关键帧已经有了：进度 0 是第 2 屏落定后的彩色墙，第 1 拍结束（0.45）是 design/screens/03-winner.html，
// 第 2 拍结束（0.95）是 design/screens/03b-next-round.html。中间的过渡在这三帧之间插出来。
// 这里只有数和公式，不碰页面：给一个进度 p，算出每样东西在哪、多透明，计数数到几。
// 页面怎么改在 03-winner.scene.ts。
//
// 表格没写到的细节（缓动、几十分之一的先后）是实现时定的，都在 WINNER_TIMING 和下面的常量里，PR 里列出来了。

/** 设计稿 1440×900 画布上的一个框 */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 卡片里的一行大字（Mute、the city.）：框的左上角在卡片里的位置，按大卡片的字号缩放 */
export interface LinePose {
  left: number;
  top: number;
  scale: number;
  /** 字距，单位 em */
  letterSpacing: number;
}

/** 卡片里的耳机盒：中心在卡片里的位置，按大卡片里的原大缩放，倾斜几度 */
export interface ProductPose {
  x: number;
  y: number;
  scale: number;
  rotate: number;
}

/** 胜出的那一张在某一刻的排法。坐标都是卡片自己的（左上角是 0, 0），box 是卡片在画布上的框 */
export interface CardLayout {
  box: Box;
  /** 卡片歪几度 */
  rotate: number;
  mute: LinePose;
  city: LinePose;
  /** the city. 多透明：横幅里是 1，大卡片里淡成两成 */
  cityOpacity: number;
  product: ProductPose;
}

/** 计数块的一种写法：小节名、数字、右边两行说明 */
export interface CounterText {
  label: string;
  value: number;
  lines: readonly [string, string];
}

export interface CounterFrame extends CounterText {
  labelOpacity: number;
  linesOpacity: number;
}

export interface WinnerPlan {
  /** 墙里胜出的那一张（墙右下的钴蓝横幅）在画布上的框 */
  tile: Box;
  counter: {
    /** 进度 0：第 2 屏落定时的样子（40 个版本） */
    wall: CounterText;
    /** 第 1 拍：1 个胜出 */
    test: CounterText;
    /** 第 2 拍：8 个新版本 */
    next: CounterText;
  };
  /** 第 2 拍的小图按什么顺序长出来：第 k 个长的是页面上的第 order[k] 张 */
  order: readonly number[];
}

/** 只有页面量得到的两个数 */
export interface WinnerMeasure {
  /** 墙那一层多放大的倍数（src/wall/WallCover.astro），16:10 时是 1 */
  cover: number;
  /** 品牌那一行缩到第 2 拍时，字还要往下挪多少（像素），见 brandShift */
  brandShift: number;
}

/** 一样东西出现的过程。still 是静态帧的样子，hidden 是还没出现（或者已经走了） */
export type Reveal =
  | { state: 'hidden' }
  | { state: 'still' }
  | { state: 'moving'; opacity: number; x: number; y: number; scale: number };

export interface CardPose {
  layout: CardLayout;
  /** 卡片跟着墙多放大的倍数，以画布中心为原点：抽出来时和墙一样，到大卡片时回到 1 */
  cover: number;
  /** 品牌那一行：以左下角为原点挪多远、缩多少，多透明 */
  brand: { x: number; y: number; scale: number; opacity: number };
  /** 「示例广告 · 非真实客户」 */
  tagOpacity: number;
  /** 右上角的「胜出」 */
  badgeOpacity: number;
  /** 投影有多重，0 到 1 */
  shadow: number;
}

export interface WinnerFrame {
  /** 墙：去色多少、亮度、透明度。still 是第 1 拍静态帧的灰墙 */
  wall:
    | { state: 'hidden' }
    | { state: 'still' }
    | {
        state: 'moving';
        grayscale: number;
        brightness: number;
        opacity: number;
      };
  /** 胜出的那一张还在墙里的原位 */
  winnerInWall: boolean;
  /** 第 1 拍的那张卡片：从墙里抽出来、放大，再转正、缩到左边 */
  card:
    { state: 'hidden' } | { state: 'still' } | ({ state: 'moving' } & CardPose);
  /** 第 2 拍静态帧里的那张卡片：缩到左边以后接手 */
  nextCard: Reveal;
  /** 「第 1 轮 · 胜出」 */
  roundOne: Reveal;
  arrow: Reveal;
  /** 「第 2 轮 · 同一个主张，8 种新讲法 · 示例」 */
  roundTwo: Reveal;
  /** 第 2 拍的 8 张新版本，和页面上的顺序一一对应 */
  tiles: Reveal[];
  counter: CounterFrame;
}

// ---------- 时间安排（motion.md 的表格，加上表格没写到的先后） ----------

export const WINNER_TIMING = {
  /** 0 → 0.15：整面墙去色变暗 */
  grayEnd: 0.15,
  /** 0.15 → 0.45：胜出的那一张从原位被抽出来，歪 2 度放大成大卡片 */
  pullStart: 0.15,
  pullEnd: 0.45,
  /** 「胜出」在抽出来的最后一段出现 */
  badgeIn: [0.38, 0.44],
  /** 品牌那一行在卡片差不多够大的时候淡进来（按抽出来这一段的进度算） */
  brandIn: [0.55, 0.85],
  /** 计数块：0.15 起旧的小节名和说明淡出；0.19 → 0.41 数字从 40 滚到 1；0.41 → 0.45 新的说明淡进来 */
  counterOut: [0.15, 0.19],
  countdown: [0.19, 0.41],
  counterLabelIn: [0.19, 0.23],
  counterLinesIn: [0.41, 0.45],
  /** 0.45 → 0.5 停一下（第 1 拍的静态帧） */
  /** 0.5 → 0.62：灰墙淡出，底色变成纯深色 */
  wallFade: [0.5, 0.62],
  /** 0.5 → 0.63：大卡片转正、缩到左边；0.63 → 0.65 换成第 2 拍静态帧里的那一张 */
  shrink: [0.5, 0.63],
  swap: [0.63, 0.65],
  /** 「胜出」、示例标签、投影在缩的前一段走掉（按缩这一段的进度算） */
  badgeOut: 0.35,
  shadowOut: 0.6,
  /** 第 2 拍的计数块：旧的淡出，0.65 换成新的 */
  nextCounterOut: [0.62, 0.65],
  nextCounterIn: [0.65, 0.69],
  /** 「第 1 轮 · 胜出」跟着卡片落到左边 */
  roundOne: [0.58, 0.65],
  /** 0.65 → 0.95：出现箭头和「第 2 轮」的说明，8 张新版本依次长出来，最后一张 0.95 长好 */
  arrow: [0.65, 0.71],
  roundTwo: [0.67, 0.73],
  growStart: 0.69,
  growEnd: 0.95,
  /** 每张用多少进度长好 */
  growEach: 0.07,
  /** 0.95 → 1 停住（第 2 拍的静态帧） */
} as const;

/** 灰墙的亮度：降到约四成（静态帧的 brightness(0.38)） */
const WALL_BRIGHTNESS = 0.38;
/** 一张小图长到一半才算露面，计数加 1 */
const TILE_REVEAL = 0.5;
/** 小图从左上角长出来：从几成大开始；前几成的路程里淡进来 */
const TILE_START_SCALE = 0.4;
const TILE_FADE = 0.4;
/** 说明文字和箭头出现时挪多远（像素）：说明从下往上，箭头从左往右 */
const LABEL_RISE = 10;
const ARROW_SLIDE = 16;

// ---------- 卡片的三种排法（照设计稿） ----------

/** 大卡片里两行字的字号和行高、耳机盒的原大（src/home/WinnerScreen.astro，照 design/screens/03-winner.html） */
export const CARD_FONT = 250;
export const CARD_LINE_HEIGHT = 0.9;
export const PRODUCT_WIDTH = 700;
export const PRODUCT_HEIGHT = 423;

/** 第 1 拍结束：design/screens/03-winner.html 里的大卡片 */
export const BIG_CARD: CardLayout = {
  box: { left: 150, top: 76, width: 1210, height: 654 },
  rotate: 2,
  mute: { left: 44, top: 18, scale: 1, letterSpacing: -0.045 },
  city: { left: 44, top: 236, scale: 1, letterSpacing: -0.045 },
  cityOpacity: 0.2,
  product: {
    x: 480 + PRODUCT_WIDTH / 2,
    y: 244 + PRODUCT_HEIGHT / 2,
    scale: 1,
    rotate: -9,
  },
};

/** 第 2 拍结束：design/screens/03b-next-round.html 里左边那一张（字 104px，耳机盒 400 宽） */
export const SMALL_CARD: CardLayout = {
  box: { left: 96, top: 176, width: 470, height: 524 },
  rotate: 0,
  mute: { left: 26, top: 18, scale: 104 / CARD_FONT, letterSpacing: -0.045 },
  city: { left: 26, top: 112, scale: 104 / CARD_FONT, letterSpacing: -0.045 },
  cityOpacity: 0.2,
  product: {
    x: 44 + 400 / 2,
    y: 232 + 242 / 2,
    scale: 400 / PRODUCT_WIDTH,
    rotate: -9,
  },
};

/**
 * 墙里那张横幅里面的排法：design/wall/tiles.json 里 winner 那一张的 html
 * （字 30px、行高 1.06、字距 -0.015em，两行；耳机盒 158×96，歪 8 度）。
 */
export const TILE_CONTENT = {
  text: {
    left: 13,
    top: 13,
    fontSize: 30,
    lineHeight: 1.06,
    letterSpacing: -0.015,
  },
  product: { left: 139, top: 44, width: 158, height: 96, rotate: -8 },
} as const;

/** 品牌那一行：大卡片里 14px、离左边 48、离底边 34；第 2 拍 12px、28、22（照两张设计稿） */
export const BRAND = {
  big: { left: 48, bottom: 34, fontSize: 14 },
  small: { left: 28, bottom: 22, fontSize: 12 },
} as const;

/**
 * 横幅的排法换算到大卡片的字和图上：卡片的框就是横幅的框，大卡片的两行字缩到 30px，
 * 摆在横幅里两行字的位置上。行高不一样（横幅 1.06，卡片 0.9），字在行里上下居中，
 * 所以缩小以后的那一行要往下挪半个行高差。
 */
export function tileLayout(tile: Box): CardLayout {
  const { text, product } = TILE_CONTENT;
  const scale = text.fontSize / CARD_FONT;
  const shift = ((text.lineHeight - CARD_LINE_HEIGHT) * text.fontSize) / 2;
  const line = text.lineHeight * text.fontSize;
  return {
    box: tile,
    rotate: 0,
    mute: {
      left: text.left,
      top: text.top + shift,
      scale,
      letterSpacing: text.letterSpacing,
    },
    city: {
      left: text.left,
      top: text.top + line + shift,
      scale,
      letterSpacing: text.letterSpacing,
    },
    cityOpacity: 1,
    product: {
      x: product.left + product.width / 2,
      y: product.top + product.height / 2,
      scale: product.width / PRODUCT_WIDTH,
      rotate: product.rotate,
    },
  };
}

/**
 * 品牌那一行缩到第 2 拍时，字还要往下挪多少。大卡片里这一行带着示例标签，是一行比字高的 flex，
 * 字在里面上下居中；第 2 拍这一行只有字。big 是大卡片里这一行的高，small 是第 2 拍这一行的高
 * （也就是 12px 的字的行高）。量不到（0）时不挪。
 */
export function brandShift(big: number, small: number): number {
  if (!(big > 0) || !(small > 0)) return 0;
  const { big: from, small: to } = BRAND;
  const text = (small * from.fontSize) / to.fontSize;
  return Math.max(0, ((big - text) / 2) * (to.fontSize / from.fontSize));
}

// ---------- 小工具 ----------

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
/** from 到 to 这一段走了几成，前后都截住 */
const ramp = (value: number, from: number, to: number) =>
  clamp01((value - from) / (to - from));
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const inOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function mixBox(a: Box, b: Box, t: number): Box {
  return {
    left: lerp(a.left, b.left, t),
    top: lerp(a.top, b.top, t),
    width: lerp(a.width, b.width, t),
    height: lerp(a.height, b.height, t),
  };
}

function mixLine(a: LinePose, b: LinePose, t: number): LinePose {
  return {
    left: lerp(a.left, b.left, t),
    top: lerp(a.top, b.top, t),
    scale: lerp(a.scale, b.scale, t),
    letterSpacing: lerp(a.letterSpacing, b.letterSpacing, t),
  };
}

export function mixLayout(a: CardLayout, b: CardLayout, t: number): CardLayout {
  return {
    box: mixBox(a.box, b.box, t),
    rotate: lerp(a.rotate, b.rotate, t),
    mute: mixLine(a.mute, b.mute, t),
    city: mixLine(a.city, b.city, t),
    cityOpacity: lerp(a.cityOpacity, b.cityOpacity, t),
    product: {
      x: lerp(a.product.x, b.product.x, t),
      y: lerp(a.product.y, b.product.y, t),
      scale: lerp(a.product.scale, b.product.scale, t),
      rotate: lerp(a.product.rotate, b.product.rotate, t),
    },
  };
}

/** 在 [from, to] 这一段里出现：之前 hidden，之后 still，中间淡进来、挪到位 */
function reveal(
  p: number,
  [from, to]: readonly [number, number],
  { x = 0, y = 0 }: { x?: number; y?: number },
): Reveal {
  if (p < from) return { state: 'hidden' };
  if (p >= to) return { state: 'still' };
  const t = ramp(p, from, to);
  const e = outCubic(t);
  return {
    state: 'moving',
    opacity: t,
    x: x * (1 - e),
    y: y * (1 - e),
    scale: 1,
  };
}

// ---------- 排程 ----------

/**
 * 第 2 拍的小图「从左上到右下依次长出来」：按到左上角的远近（左边距加上边距）排，
 * 一样远的上面一行先。返回页面上的序号。
 */
export function growthOrder(
  tiles: readonly { left: number; top: number }[],
): number[] {
  return tiles
    .map((tile, index) => ({ index, key: tile.left + tile.top, top: tile.top }))
    .sort((a, b) => a.key - b.key || a.top - b.top)
    .map(({ index }) => index);
}

/** 第 k 个长的那一张，什么进度开始长 */
export function growStart(k: number, count: number): number {
  const { growStart: first, growEnd, growEach } = WINNER_TIMING;
  const last = growEnd - growEach;
  return count > 1 ? first + ((last - first) * k) / (count - 1) : last;
}

function tilesFrame(
  plan: WinnerPlan,
  p: number,
): { tiles: Reveal[]; revealed: number } {
  const { growEach } = WINNER_TIMING;
  const tiles: Reveal[] = plan.order.map(() => ({ state: 'hidden' }));
  let revealed = 0;
  plan.order.forEach((index, k) => {
    const s = ramp(
      p,
      growStart(k, plan.order.length),
      growStart(k, plan.order.length) + growEach,
    );
    if (s >= TILE_REVEAL) revealed += 1;
    if (s <= 0) return;
    if (s >= 1) {
      tiles[index] = { state: 'still' };
      return;
    }
    tiles[index] = {
      state: 'moving',
      opacity: ramp(s, 0, TILE_FADE),
      x: 0,
      y: 0,
      scale: lerp(TILE_START_SCALE, 1, outCubic(s)),
    };
  });
  return { tiles, revealed };
}

/** 计数块：40 → 1 → 8，小节名和说明跟着换 */
export function counterFrame(
  plan: WinnerPlan,
  p: number,
  revealed: number,
): CounterFrame {
  const T = WINNER_TIMING;
  const { wall, test, next } = plan.counter;
  if (p < T.counterOut[0]) {
    return { ...wall, labelOpacity: 1, linesOpacity: 1 };
  }
  if (p < T.countdown[0]) {
    const fade = 1 - ramp(p, ...T.counterOut);
    return { ...wall, labelOpacity: fade, linesOpacity: fade };
  }
  if (p < T.nextCounterOut[0]) {
    // 数字从墙上的版本数滚到胜出的张数，越到后面越慢；说明在数字落到 1 以后才出来
    const t = outCubic(ramp(p, ...T.countdown));
    return {
      label: test.label,
      value: Math.round(lerp(wall.value, test.value, t)),
      lines: test.lines,
      labelOpacity: ramp(p, ...T.counterLabelIn),
      linesOpacity: ramp(p, ...T.counterLinesIn),
    };
  }
  if (p < T.nextCounterIn[0]) {
    const fade = 1 - ramp(p, ...T.nextCounterOut);
    return { ...test, labelOpacity: fade, linesOpacity: fade };
  }
  // 第 2 拍：数字跟着长出来的小图涨，从 1 到 8
  const fade = ramp(p, ...T.nextCounterIn);
  return {
    label: next.label,
    value: Math.min(next.value, Math.max(test.value, revealed)),
    lines: next.lines,
    labelOpacity: fade,
    linesOpacity: fade,
  };
}

function cardFrame(
  plan: WinnerPlan,
  p: number,
  measure: WinnerMeasure,
): WinnerFrame['card'] {
  const T = WINNER_TIMING;
  if (p < T.pullStart) return { state: 'hidden' };
  if (p < T.pullEnd) {
    const t = ramp(p, T.pullStart, T.pullEnd);
    const e = inOutCubic(t);
    return {
      state: 'moving',
      layout: mixLayout(tileLayout(plan.tile), BIG_CARD, e),
      cover: lerp(measure.cover, 1, e),
      brand: { x: 0, y: 0, scale: 1, opacity: ramp(t, ...T.brandIn) },
      tagOpacity: 1,
      badgeOpacity: ramp(p, ...T.badgeIn),
      shadow: e,
    };
  }
  if (p < T.shrink[0]) return { state: 'still' };
  if (p < T.swap[1]) {
    const t = ramp(p, ...T.shrink);
    const e = inOutCubic(t);
    const { big, small } = BRAND;
    return {
      state: 'moving',
      layout: mixLayout(BIG_CARD, SMALL_CARD, e),
      cover: 1,
      brand: {
        x: (small.left - big.left) * e,
        y: (big.bottom - small.bottom + measure.brandShift) * e,
        scale: lerp(1, small.fontSize / big.fontSize, e),
        opacity: 1,
      },
      tagOpacity: 1 - ramp(t, 0, T.badgeOut),
      badgeOpacity: 1 - ramp(t, 0, T.badgeOut),
      shadow: 1 - ramp(t, 0, T.shadowOut),
    };
  }
  return { state: 'hidden' };
}

function wallFrame(p: number): WinnerFrame['wall'] {
  const T = WINNER_TIMING;
  if (p < T.grayEnd) {
    const g = inOutCubic(ramp(p, 0, T.grayEnd));
    return {
      state: 'moving',
      grayscale: g,
      brightness: lerp(1, WALL_BRIGHTNESS, g),
      opacity: 1,
    };
  }
  if (p < T.wallFade[0]) return { state: 'still' };
  if (p < T.wallFade[1]) {
    return {
      state: 'moving',
      grayscale: 1,
      brightness: WALL_BRIGHTNESS,
      opacity: 1 - ramp(p, ...T.wallFade),
    };
  }
  return { state: 'hidden' };
}

/** 进度 p 时这一屏的样子 */
export function winnerFrame(
  plan: WinnerPlan,
  progress: number,
  measure: WinnerMeasure,
): WinnerFrame {
  const p = clamp01(progress);
  const T = WINNER_TIMING;
  const { tiles, revealed } = tilesFrame(plan, p);
  return {
    wall: wallFrame(p),
    winnerInWall: p < T.pullStart,
    card: cardFrame(plan, p, measure),
    nextCard:
      p < T.swap[0]
        ? { state: 'hidden' }
        : p >= T.swap[1]
          ? { state: 'still' }
          : {
              state: 'moving',
              opacity: ramp(p, ...T.swap),
              x: 0,
              y: 0,
              scale: 1,
            },
    roundOne: reveal(p, T.roundOne, { y: LABEL_RISE }),
    arrow: reveal(p, T.arrow, { x: -ARROW_SLIDE }),
    roundTwo: reveal(p, T.roundTwo, { y: LABEL_RISE }),
    tiles,
    counter: counterFrame(plan, p, revealed),
  };
}

// ---------- 写进样式里的字符串 ----------

/** 去掉浮点数尾巴上的零碎，写进样式里短一点 */
const num = (value: number) => String(Math.round(value * 1000) / 1000);

/**
 * 卡片自己的 transform（transform-origin 是卡片中心，和静态帧的 rotate(2deg) 一样）：
 * 先歪，再按墙的倍数以画布中心为原点放大。放大的原点不在卡片中心，差出来的那一段用 translate 补上。
 */
export function cardTransform(pose: CardPose): string {
  const { box, rotate } = pose.layout;
  const s = pose.cover;
  const dx = (s - 1) * (box.left + box.width / 2 - 720);
  const dy = (s - 1) * (box.top + box.height / 2 - 450);
  return `translate(${num(dx)}px, ${num(dy)}px) rotate(${num(rotate)}deg) scale(${num(s)})`;
}

/** 一行大字的 transform（transform-origin 是左上角）：从大卡片里的原位挪到 pose 的位置 */
export function lineTransform(
  pose: LinePose,
  still: { left: number; top: number },
): string {
  return `translate(${num(pose.left - still.left)}px, ${num(pose.top - still.top)}px) scale(${num(pose.scale)})`;
}

/** 耳机盒的 transform（transform-origin 是图的中心） */
export function productTransform(pose: ProductPose): string {
  const still = BIG_CARD.product;
  return `translate(${num(pose.x - still.x)}px, ${num(pose.y - still.y)}px) rotate(${num(pose.rotate)}deg) scale(${num(pose.scale)})`;
}

export function shadowValue(shadow: number): string {
  if (shadow <= 0) return 'none';
  // 静态帧：0 50px 90px rgba(0,0,0,0.55)
  return `0 ${num(50 * shadow)}px ${num(90 * shadow)}px rgba(0, 0, 0, ${num(0.55 * shadow)})`;
}

export function wallFilter(grayscale: number, brightness: number): string {
  if (grayscale <= 0 && brightness >= 1) return 'none';
  return `grayscale(${num(grayscale)}) brightness(${num(brightness)})`;
}

/** 说明文字、箭头、小图出现途中的 transform（transform-origin 是左上角：小图从左上角长出来） */
export function revealTransform(
  pose: Extract<Reveal, { state: 'moving' }>,
): string {
  return `translate(${num(pose.x)}px, ${num(pose.y)}px) scale(${num(pose.scale)})`;
}

/** 一个元素这一帧要写的内联样式。值是空字符串的那一项去掉（回到样式表里的值） */
export type InlineStyles = Record<string, string>;

/** 透明度：1 就不写，回到样式表里的值 */
export const opacityValue = (opacity: number): string =>
  opacity >= 1 ? '' : num(opacity);

export function revealStyles(
  pose: Extract<Reveal, { state: 'moving' }>,
): InlineStyles {
  return {
    opacity: opacityValue(pose.opacity),
    transform: revealTransform(pose),
    'transform-origin': '0 0',
  };
}

export interface CardStyles {
  card: InlineStyles;
  mute: InlineStyles;
  city: InlineStyles;
  product: InlineStyles;
  brand: InlineStyles;
  tag: InlineStyles;
  badge: InlineStyles;
}

/** 卡片在路上时，卡片和里面每一样东西的内联样式 */
export function cardStyles(pose: CardPose): CardStyles {
  const { layout, brand } = pose;
  const line = (line: LinePose, still: LinePose, opacity = 1) => ({
    'transform-origin': '0 0',
    transform: lineTransform(line, still),
    'letter-spacing': `${num(line.letterSpacing)}em`,
    opacity: num(opacity),
  });
  return {
    card: {
      left: `${num(layout.box.left)}px`,
      top: `${num(layout.box.top)}px`,
      width: `${num(layout.box.width)}px`,
      height: `${num(layout.box.height)}px`,
      transform: cardTransform(pose),
      'box-shadow': shadowValue(pose.shadow),
    },
    mute: line(layout.mute, BIG_CARD.mute),
    city: line(layout.city, BIG_CARD.city, layout.cityOpacity),
    product: { transform: productTransform(layout.product) },
    brand: {
      'transform-origin': '0 100%',
      transform: `translate(${num(brand.x)}px, ${num(brand.y)}px) scale(${num(brand.scale)})`,
      opacity: opacityValue(brand.opacity),
    },
    tag: { opacity: opacityValue(pose.tagOpacity) },
    badge: { opacity: opacityValue(pose.badgeOpacity) },
  };
}

export function wallStyles(
  wall: Extract<WinnerFrame['wall'], { state: 'moving' }>,
): InlineStyles {
  return {
    filter: wallFilter(wall.grayscale, wall.brightness),
    opacity: opacityValue(wall.opacity),
  };
}
