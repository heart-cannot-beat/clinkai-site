// 第 5 屏「只有字」的动效（M-06）。动法照 design/motion.md「05 其余四层：只有字」，没有小样：
// 四行平分进度，从上到下依次亮起，当前行实色、其余三成，换行时很短地交叉过渡。
// 进度 0 就是静态帧，所以不用处理「GSAP 还没下载完」的那一小会儿。
// 每一行亮多少的公式在 layers-motion.ts；这里只把它写进每一行的 --row-light，而且只写变了的。
import { defineScene } from '../scenes/define';
import { LAYER_ROWS, ROW_LIGHT_PROPERTY, rowLight } from './layers-motion';

export default defineScene(({ sticky, onProgress }) => {
  const rows = [...sticky.querySelectorAll<HTMLElement>('[data-layer-row]')];
  if (rows.length !== LAYER_ROWS) {
    throw new Error(
      `第 5 屏的画面不全：应该有 ${LAYER_ROWS} 行，找到 ${rows.length} 行`,
    );
  }

  const still = rows.map((row) => row.getAttribute('style'));
  const shown = rows.map(() => Number.NaN);

  onProgress((progress) => {
    rows.forEach((row, index) => {
      const light = rowLight(progress, index);
      if (light === shown[index]) return;
      shown[index] = light;
      row.style.setProperty(ROW_LIGHT_PROPERTY, String(light));
    });
  });

  // 退回静态帧：亮暗交还给静态帧的 .dim
  return () => {
    rows.forEach((row, index) => {
      const style = still[index];
      if (style === null || style === undefined) row.removeAttribute('style');
      else row.setAttribute('style', style);
    });
  };
});
