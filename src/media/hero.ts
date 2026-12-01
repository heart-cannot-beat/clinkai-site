// 首屏（design/screens/01-hero.html）叠板上的三张示例图。整站只有它们是首屏的图：
// 立即加载、优先下载，总体积有上限（budget.ts）。首页（P-01）的叠板用这里的数。

/** 三块板上的图，按设计稿里出现的顺序（从下往上） */
export const HERO_BOARD_IMAGES = [
  'acme_moon.jpg',
  'ugc_dawn.jpg',
  'dew_dots.jpg',
] as const;

/** 叠板是 280×280 的方块，整摞放大 1.36 倍：图在画布上铺开约 381 像素 */
export const HERO_BOARD = { size: 280, scale: 1.36 } as const;

export const HERO_IMAGE_SIZE = Math.round(HERO_BOARD.size * HERO_BOARD.scale);

/**
 * 动效版板上多出来的图（#62）显示多大。板里的长度照小样（300 的板）按 280 / 300 换算，再乘整摞的 1.36。
 * 这些图只在动效挂上去以后才放进页面，延迟加载，不算首屏的图。
 */
const PLANE = HERO_BOARD.size / 300;
const onCanvas = (length: number) => Math.round(length * HERO_BOARD.scale);

/** 达人板左下角的小头像：小样里 26 像素 */
export const HERO_AVATAR_SIZE = onCanvas(26 * PLANE);

/** 内容板的四宫格：小样里四宫格离板边上 40、左右下 14，格与格之间隔 8 */
export const HERO_TILE_SIZE = {
  width: onCanvas((HERO_BOARD.size - 2 * 14 * PLANE) / 2 - 4 * PLANE),
  height: onCanvas((HERO_BOARD.size - (40 + 14) * PLANE) / 2 - 4 * PLANE),
} as const;
