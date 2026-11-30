// 首页第 2 屏左下角计数块的文字，照抄 design/copy.md「02 出素材 · 铺满」。
// 数字不写在这里：版本数、语言数、尺寸数从版本墙的数据里数（src/wall/）。
// 静态帧（src/home/WallScreen.astro）和动效（src/home/02-wall.scene.ts，计数从 1 涨到 40）共用这一份。

export const WALL_COUNTER_LABEL = '03 / 广告投放 · 出素材';

/** 数字右边的两行说明 */
export function wallCounterLines(
  languages: number,
  sizes: number,
): readonly [string, string] {
  return ['个版本，同一个创意', `${languages} 种语言 · ${sizes} 种尺寸 · 示例`];
}
