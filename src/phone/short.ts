// 手机矮屏（P-02b，#97）：design/motion.md「手机版 · 矮屏」。CSS 那一半在 src/styles/short.css，公式一样：
// 屏高 H 在 664 到 844 之间时，每个数在 844 那一帧和 664 那一帧之间按比例取；比 664 矮照 664；比 844 高照 P-02。

/** 两帧的屏高 */
export const SHORT_FRAME = { tall: 844, short: 664 } as const;

/**
 * 离 844 那一帧有多远（CSS 的 --short-u）：844 及以上是 0，664 及以下是 1。
 * motion.md 写的 t = (H − 664) ÷ 180 是 1 − u
 */
export function shortness(height: number): number {
  const span = SHORT_FRAME.tall - SHORT_FRAME.short;
  return Math.min(1, Math.max(0, (SHORT_FRAME.tall - height) / span));
}

/**
 * 一屏量出来的高（固定层或画布的 clientHeight）离 844 那一帧有多远。量不到（还没排版，是 0）时
 * 当成 844 那一帧
 */
export function measuredShortness(height: number): number {
  return height > 0 ? shortness(height) : 0;
}

/** 844 那一帧的数 tall、664 那一帧的数 short，在 u 处取多少（u = 0 时正好是 tall） */
export function between(tall: number, short: number, u: number): number {
  return u === 0 ? tall : tall + (short - tall) * u;
}

/**
 * 首屏比 664 矮时（CSS 的 --short-k）：页头以下（离顶 58）、角落部件以上（离底 84）那一块，
 * 照 664 那一帧排好，再按 (H − 142) ÷ 522 缩小，以 (屏幕正中, 58) 为原点。664 及以上是 1
 */
export const HERO_FIT = { top: 58, bottom: 84 } as const;

export function heroFit(height: number): number {
  const room = SHORT_FRAME.short - HERO_FIT.top - HERO_FIT.bottom;
  return Math.min(
    1,
    Math.max(0, (height - HERO_FIT.top - HERO_FIT.bottom) / room),
  );
}

function trim(value: number): string {
  return String(Math.round(value * 10000) / 10000);
}

/**
 * 写进样式的数：844 那一帧是 tall、664 那一帧是 short，跟着 --short-u 走。
 * 两帧一样时直接写这个数。unit 是单位（缩放倍数这种纯数传 ''）
 */
export function shortCss(tall: number, short: number, unit = 'px'): string {
  if (tall === short) return `${trim(tall)}${unit}`;
  return `calc(${trim(tall)}${unit} + ${trim(short - tall)}${unit} * var(--short-u))`;
}
