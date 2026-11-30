// 第 6 屏「一个点」的动法（M-06），照 design/motion.md「06 结尾：一个点」的表格：
// 0 → 0.4 MAKE IT 和 COUNT 两行进场；0.4 → 0.6 句号从上方落下，弹一次落定；
// 0.6 → 1 下面的介绍、两个产品名和两个按钮出现。进度 1 就是静态帧 design/screens/06-ending.html。
// 表格没写到的（每一段里谁先谁后、缓动、落多高、弹多高、影子怎么跟着）是实现时定的，都在这里。
// 这里只有数和公式；写到页面上的是 06-ending.scene.ts。

/** 场景外层几个屏高（工单 #36：约 2.5 个屏高） */
export const ENDING_SCENE_LENGTH = 2.5;

export interface Span {
  start: number;
  end: number;
}

export const ENDING_TIMING = {
  /**
   * 两行大字，从上往下：MAKE IT、COUNT。每一行从自己那一行的底边升上来，
   * 像从一条缝里露出来；MAKE IT 先走，COUNT 晚 0.12（实现时定的）
   */
  lines: [
    { start: 0, end: 0.28 },
    { start: 0.12, end: 0.4 },
  ] as readonly Span[],
  /**
   * 句号：start 起从上方落下（越落越快），land 第一次落地，弹到 bounce 最高，settle 落定。
   * land、bounce 是实现时定的。第 6 屏的「叮」（M-10）接在 settle（落定），见 ENDING_CLINK
   */
  period: { start: 0.4, land: 0.54, bounce: 0.57, settle: 0.6 },
  /** 下面的三样依次淡入、往上走一点：介绍、两个产品名、两个按钮。0.82 → 1 停住（实现时定的） */
  intro: { start: 0.6, end: 0.72 } as Span,
  products: { start: 0.65, end: 0.77 } as Span,
  actions: { start: 0.7, end: 0.82 } as Span,
} as const;

/**
 * 句号落定的那一刻响一声「叮」（M-10，#38）。工单写的是「句号落定的那一刻（进度约 0.6）」，
 * 就是 settle；第一次落地（land，0.54）不响。响过以后往回滚到句号第一次落地之前（离开地面），
 * 才算下一次经过。音高和音量是 sound.ts 的 DOT_CLINK。
 */
export const ENDING_CLINK = {
  at: ENDING_TIMING.period.settle,
  rearm: ENDING_TIMING.period.land,
} as const;

/**
 * 句号从多高落下（画布像素，实现时定的）。句号顶在画布 477px 处、直径 186，
 * 往上 720 时整个在画布上面，看不见。
 */
export const PERIOD_FALL = 720;

/** 落地以后弹起来多高（实现时定的。第 4 屏直径 170 的句号弹 40，这里按直径同比） */
export const PERIOD_BOUNCE = 44;

/** 句号离地多高以内，地上的影子才出现；越近越实、越大（实现时定的） */
export const SHADOW_REACH = 360;

/** 影子最小缩到多大（句号离地 SHADOW_REACH 那一刻） */
export const SHADOW_MIN_SCALE = 0.5;

/** 下面三样出现时往上走多少（画布像素，实现时定的） */
export const FOOTER_RISE = 24;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** 进度落在 [start, end] 的哪里，0 到 1 */
const segment = (progress: number, { start, end }: Span) =>
  clamp01((progress - start) / (end - start));

/** 缓出：先快后慢，停得稳（实现时定的） */
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** 第 index 行大字（0 是 MAKE IT，1 是 COUNT）露出来多少：0 是整行藏在底边下面，1 是静态帧 */
export function lineShown(progress: number, index: number): number {
  const span = ENDING_TIMING.lines[index];
  if (!span) throw new Error(`第 6 屏只有两行大字，没有第 ${index} 行`);
  return easeOut(segment(progress, span));
}

/**
 * 一行大字露出 shown 时的样子：整行往下错开、底下被裁掉同样多（都按这一行自己的高度算），
 * 看上去是从这一行的底边升上来。露全了返回 null：回到静态帧，不留裁切，
 * 不然之后从上方落下来的句号会被 COUNT 这一行的裁切挡住。
 */
export function lineStyle(
  shown: number,
): { transform: string; clipPath: string } | null {
  if (shown >= 1) return null;
  const hidden = ((1 - shown) * 100).toFixed(3);
  return {
    transform: `translate3d(0, ${hidden}%, 0)`,
    clipPath: `inset(0 0 ${hidden}% 0)`,
  };
}

/**
 * 句号在这个进度往下错开多少画布像素（负数是在上面，0 就是静态帧的位置）。
 * 先加速落下（二次方），落地后弹起 PERIOD_BOUNCE 再落回去，只弹一次。
 */
export function periodOffset(progress: number): number {
  const { start, land, bounce, settle } = ENDING_TIMING.period;
  if (progress <= start) return -PERIOD_FALL;
  if (progress < land) {
    const fall = segment(progress, { start, end: land });
    return -PERIOD_FALL * (1 - fall ** 2);
  }
  // 「|| 0」：落地那一刻算出来是 -0，写成 0
  if (progress < bounce) {
    const rise = segment(progress, { start: land, end: bounce });
    return -PERIOD_BOUNCE * (1 - (1 - rise) ** 2) || 0;
  }
  if (progress < settle) {
    const drop = segment(progress, { start: bounce, end: settle });
    return -PERIOD_BOUNCE * (1 - drop ** 2) || 0;
  }
  return 0;
}

/** 句号还没开始落（还在画布上面）：这时连同影子一起藏着 */
export function periodWaiting(progress: number): boolean {
  return progress <= ENDING_TIMING.period.start;
}

/** 地上的影子有多实：句号离地 SHADOW_REACH 以上是 0，落在地上是 1（就是静态帧） */
export function shadowStrength(offset: number): number {
  return clamp01(1 + offset / SHADOW_REACH);
}

/** 影子有多大：跟着有多实，从 SHADOW_MIN_SCALE 到原大 */
export function shadowScale(strength: number): number {
  return SHADOW_MIN_SCALE + (1 - SHADOW_MIN_SCALE) * strength;
}

/** 下面三样之一出现了多少：在自己那一段里从 0 到 1 */
export function footerShown(progress: number, span: Span): number {
  return easeOut(segment(progress, span));
}
