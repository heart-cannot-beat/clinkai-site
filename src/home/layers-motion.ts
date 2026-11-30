// 第 5 屏「只有字」的动法（M-06），照 design/motion.md「05 其余四层：只有字」：
// 四行平分进度，从上到下依次亮起；当前行是实色，其余三行约三成透明度，换行时用很短的过渡。
// 进度 0 就是静态帧 design/screens/05-layers.html（第一行亮）。
// 这里只有数和公式；写到页面上的是 05-layers.scene.ts，三成和实色的颜色写在 LayersScreen.astro 的样式里。

/** 场景外层几个屏高（工单 #36：约 2.5 个屏高，这一屏节奏要快） */
export const LAYERS_SCENE_LENGTH = 2.5;

/** 四行：策略、品牌、内容、结论 */
export const LAYER_ROWS = 4;

/**
 * 换行的过渡占多少进度（实现时定的）：以两行的交界（0.25、0.5、0.75）为中点，前后各一半。
 * 外层 2.5 个屏高，滚 1.5 个屏高走完；900 高的窗口里 0.04 约是 54px 的滚动。
 */
export const ROW_FADE = 0.04;

/** 页面上一行亮多少写在这个样式变量里：1 是实色，0 是没轮到的三成 */
export const ROW_LIGHT_PROPERTY = '--row-light';

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** 过渡的曲线：两头慢、中间快（实现时定的） */
const smooth = (t: number) => t * t * (3 - 2 * t);

/** 过了第 boundary 个交界多少：交界前 ROW_FADE / 2 是 0，交界后 ROW_FADE / 2 是 1 */
function passed(progress: number, boundary: number): number {
  const at = boundary / LAYER_ROWS;
  return smooth(clamp01((progress - at + ROW_FADE / 2) / ROW_FADE));
}

/**
 * 第 index 行（从 0 数）在这个进度亮多少：1 是实色，0 是三成。
 * 换行的那一小段里，暗下去的那一行和亮起来的那一行加起来始终是 1。
 */
export function rowLight(progress: number, index: number): number {
  if (!Number.isInteger(index) || index < 0 || index >= LAYER_ROWS) {
    throw new Error(`第 5 屏只有 ${LAYER_ROWS} 行，没有第 ${index} 行`);
  }
  const on = index === 0 ? 1 : passed(progress, index);
  const off = index === LAYER_ROWS - 1 ? 0 : passed(progress, index + 1);
  return on - off;
}
