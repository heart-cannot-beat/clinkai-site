// 第 2 屏「铺满」的动效（M-03）。动法照 design/motion.md「02 出素材：铺满」和小样
// design/motion/wall-prototype/：深色底上只有母版一张 → 母版缩回原位 → 其余 39 张从母版背后
// 带纵深飞出来、落定 → 0.92 以后停住，和静态帧一模一样。
// 进度由骨架的时间线给（onProgress）；每张小图在哪、多糊、计数到几，公式在 wall-motion.ts。
// 这里只管把算出来的样子写到页面上，并且只写变了的：模糊最贵，变化不到 0.4px 不重写。
// 左下角圆点换成全站同一个声音开关（M-10）；这一屏不响。
import { SOUND_TOGGLE_LABEL } from '../data/site';
import { wallCounterLines } from '../data/wall';
import { defineScene } from '../scenes/define';
import { mountSoundToggle, sound } from '../scenes/sound';
import {
  flightTransform,
  keyVisualTransform,
  planWallMotion,
  wallFrame,
  type FlightPose,
  type WallMotionTile,
} from './wall-motion';

/** 模糊变化不到这么多（像素）就不重写 filter */
const BLUR_STEP = 0.4;

type TileState = FlightPose['state'];

/** 从页面上的小图读出位置、比例、语言：位置在内联样式里，其余在 data-* 上（VersionWall annotated） */
function readTile(element: HTMLElement): WallMotionTile {
  const px = (value: string) => {
    const number = Number.parseFloat(value);
    if (!Number.isFinite(number)) {
      throw new Error(`第 2 屏有一张小图的位置读不出来：${element.outerHTML}`);
    }
    return number;
  };
  const ratio = element.dataset.ratio;
  if (!ratio) throw new Error('第 2 屏有一张小图没有记比例（data-ratio）');
  return {
    left: px(element.style.left),
    top: px(element.style.top),
    width: px(element.style.width),
    height: px(element.style.height),
    ratio,
    language: element.dataset.language ?? null,
    keyVisual: element.hasAttribute('data-key-visual'),
  };
}

export default defineScene(({ sticky, onProgress }) => {
  const tiles = [...sticky.querySelectorAll<HTMLElement>('[data-tile]')];
  const value = sticky.querySelector<HTMLElement>('[data-counter-value]');
  const languageLine = [
    ...sticky.querySelectorAll<HTMLElement>('[data-counter-line]'),
  ][1];
  const soundDot = sticky.querySelector<HTMLElement>('[data-sound-dot]');
  if (tiles.length === 0 || !value || !languageLine || !soundDot) {
    throw new Error('第 2 屏的画面不全：找不到小图、计数块或左下角圆点');
  }

  const plan = planWallMotion(tiles.map(readTile));
  const keyVisual = tiles[plan.keyVisual]!;

  // 静态帧的样子，退回静态帧、落定的时候原样放回去
  const stillStyles = tiles.map((tile) => tile.getAttribute('style') ?? '');
  const stillValue = value.textContent;
  const stillLine = languageLine.textContent;

  // 每张飞出来的小图现在是什么状态、模糊写到了多少：只在变了的时候改页面
  const states: TileState[] = plan.flights.map(() => 'settled');
  const blurs: number[] = plan.flights.map(() => 0);
  let keyVisualMoving = false;
  let shown = { versions: -1, languages: -1, sizes: -1 };

  const restore = (index: number) =>
    tiles[index]!.setAttribute('style', stillStyles[index]!);

  onProgress((progress) => {
    const frame = wallFrame(plan, progress);

    // 母版
    if (frame.keyVisual) {
      keyVisual.style.transform = keyVisualTransform(frame.keyVisual);
      keyVisualMoving = true;
    } else if (keyVisualMoving) {
      restore(plan.keyVisual);
      keyVisualMoving = false;
    }

    // 其余 39 张
    frame.flights.forEach((pose, k) => {
      const index = plan.flights[k]!.tile;
      const style = tiles[index]!.style;
      if (pose.state !== states[k]) {
        restore(index);
        blurs[k] = 0;
        if (pose.state === 'hidden') style.visibility = 'hidden';
        if (pose.state === 'flying') {
          style.willChange = 'transform, opacity, filter';
          style.backfaceVisibility = 'hidden';
        }
        states[k] = pose.state;
      }
      if (pose.state !== 'flying') return;

      style.opacity = String(pose.opacity);
      style.transform = flightTransform(pose);
      if (Math.abs(pose.blur - blurs[k]!) > BLUR_STEP) {
        style.filter = pose.blur > 0 ? `blur(${pose.blur.toFixed(1)}px)` : '';
        blurs[k] = pose.blur;
      }
    });

    // 计数块：一张真正露面才加 1；语言、尺寸跟着涨
    if (frame.versions !== shown.versions) {
      value.textContent = String(frame.versions);
    }
    if (frame.languages !== shown.languages || frame.sizes !== shown.sizes) {
      languageLine.textContent = wallCounterLines(
        frame.languages,
        frame.sizes,
      )[1];
    }
    shown = frame;
  });

  // 声音开关：和首屏是同一个；这一屏是重复出现的那几个之一，对读屏隐藏、不进 Tab 顺序。
  // 放在最后：前面哪一步出错，就不会留下一个没人拿掉的开关
  const unmountToggle = mountSoundToggle(soundDot, sound, SOUND_TOGGLE_LABEL, {
    decorative: true,
  });

  // 退回静态帧：小图的样式和计数的文字都放回去，开关换回圆点
  return () => {
    unmountToggle();
    tiles.forEach((_, index) => restore(index));
    value.textContent = stillValue;
    languageLine.textContent = stillLine;
  };
});
