// 第 5 屏「只有字」的动效（M-06）。动法照 design/motion.md「05 其余四层：只有字」，没有小样：
// 四行平分进度，从上到下依次亮起，当前行实色、其余三成，换行时很短地交叉过渡。
// 进度 0 就是静态帧，所以不用处理「GSAP 还没下载完」的那一小会儿。
// 每一行亮多少的公式在 layers-motion.ts；这里只把它写进每一行的 --row-light，而且只写变了的。
// 左下角圆点换成全站同一个声音开关（M-10）；这一屏不响。
import { SOUND_TOGGLE_LABEL } from '../data/site';
import { defineScene } from '../scenes/define';
import { mountSoundToggle, sound } from '../scenes/sound';
import { LAYER_ROWS, ROW_LIGHT_PROPERTY, rowLight } from './layers-motion';

export default defineScene(({ sticky, onProgress }) => {
  const rows = [...sticky.querySelectorAll<HTMLElement>('[data-layer-row]')];
  if (rows.length !== LAYER_ROWS) {
    throw new Error(
      `第 5 屏的画面不全：应该有 ${LAYER_ROWS} 行，找到 ${rows.length} 行`,
    );
  }
  const soundDot = sticky.querySelector<HTMLElement>('[data-sound-dot]');
  if (!soundDot) throw new Error('第 5 屏的画面不全：找不到左下角圆点');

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

  // 声音开关：和首屏是同一个；这一屏是重复出现的那几个之一，对读屏隐藏、不进 Tab 顺序。
  // 放在最后：前面哪一步出错，就不会留下一个没人拿掉的开关
  const unmountToggle = mountSoundToggle(soundDot, sound, SOUND_TOGGLE_LABEL, {
    decorative: true,
  });

  // 退回静态帧：亮暗交还给静态帧的 .dim，开关换回圆点
  return () => {
    unmountToggle();
    rows.forEach((row, index) => {
      const style = still[index];
      if (style === null || style === undefined) row.removeAttribute('style');
      else row.setAttribute('style', style);
    });
  };
});
