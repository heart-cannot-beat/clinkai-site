// 第 4 屏「一条流」的动效（M-05）。动法照 design/motion.md「04 达人：一条流」，没有小样：
// 0 → 0.6 五列竖屏视频往上快刷、越来越慢，到 0.6 每一列停在静态帧的位置，中间那条显示封面图；
// 0.6 → 0.75 纸色的句号从上方落到中间那条视频的右下角，弹一次落定；
// 0.75 → 1 口播贴纸和账号名出现，中间那条从头开始播放。往回滚原样倒回去，过 0.75 视频停下、回到封面图。
// 位置和透明度的公式在 creators-feed.ts，这里只管写到页面上，而且只写变了的。
// 刷过去的格子是从这一屏已有的同一张图复制出来的，只在动效里有，退回静态帧时拿掉。
import { SCENE_CUE_ATTRIBUTE } from '../media/video';
import { defineScene } from '../scenes/define';
import {
  CREATORS_TIMING,
  feedOffset,
  feedTransform,
  overlayOpacity,
  periodOffset,
  planFeed,
  videoCued,
} from './creators-feed';

export default defineScene(({ sticky, onProgress }) => {
  const one = <T extends Element>(selector: string): T => {
    const found = sticky.querySelector<T>(selector);
    if (!found) throw new Error(`第 4 屏的画面不全：找不到 ${selector}`);
    return found;
  };
  const statics = [
    ...sticky.querySelectorAll<HTMLElement>('[data-feed-column]'),
  ];
  const main = one<HTMLElement>('[data-feed-main]');
  const video = one<HTMLVideoElement>('video[data-example-video]');
  const period = one<HTMLElement>('[data-feed-period]');
  const sticker = one<HTMLElement>('[data-feed-sticker]');
  const handle = one<HTMLElement>('[data-feed-handle]');
  const shade = one<HTMLElement>('[data-feed-shade]');

  const columnOf = (element: HTMLElement) => Number(element.dataset.feedColumn);
  const plan = planFeed();

  // 同一张图在页面上的 <picture>：中间那列先找同样大小的，没有就拿两侧的（反正是糊的）
  const pictureFor = (file: string, column: number): Element => {
    const found = (figures: HTMLElement[]) =>
      figures
        .find((figure) => figure.dataset.feedImage === file)
        ?.querySelector(':scope > picture');
    const picture =
      found(statics.filter((figure) => columnOf(figure) === column)) ??
      found(statics);
    if (!picture) throw new Error(`第 4 屏找不到 ${file} 这张图来补格子`);
    return picture;
  };

  // 往上补的格子：照这一列最上面那条复制一个框，换上那一格的图。对读屏隐藏，图的说明清空
  const fills = plan.flatMap((column) => {
    const template = statics.find(
      (figure) => columnOf(figure) === column.index && figure !== main,
    );
    if (!template) throw new Error(`第 4 屏第 ${column.index} 列是空的`);
    return column.fills.map((slot) => {
      const figure = template.cloneNode(false) as HTMLElement;
      figure.style.top = `${slot.top}px`;
      figure.dataset.feedImage = slot.file;
      figure.dataset.feedFill = '';
      const picture = pictureFor(slot.file, column.index).cloneNode(true);
      for (const img of (picture as Element).querySelectorAll('img')) {
        img.alt = '';
      }
      figure.append(picture);
      return figure;
    });
  });
  // 放在最前面：画在别的东西下面
  statics[0]!.before(...fills);

  // 静态帧的样子：回到静态帧的位置、退回静态帧的时候原样放回去
  const moving = [...statics, ...fills, period, sticker, handle, shade];
  const still = new Map(
    moving.map((element) => [element, element.getAttribute('style')]),
  );
  const restore = (element: HTMLElement) => {
    const style = still.get(element);
    if (style === null || style === undefined) element.removeAttribute('style');
    else element.setAttribute('style', style);
  };
  const place = (element: HTMLElement, transform: string | null) => {
    if (transform === null) return restore(element);
    element.style.transform = transform;
    element.style.willChange = 'transform';
  };

  const members = plan.map((column) =>
    [...statics, ...fills].filter(
      (element) => columnOf(element) === column.index,
    ),
  );
  const shownFeed = plan.map(() => Number.NaN);
  let shownPeriod = Number.NaN;
  const shownOpacity = new Map<HTMLElement, number>();

  const fade = (element: HTMLElement, opacity: number) => {
    if (shownOpacity.get(element) === opacity) return;
    shownOpacity.set(element, opacity);
    if (opacity === 1) restore(element);
    else element.style.opacity = String(opacity);
  };

  onProgress((progress) => {
    // 五列：往下错开，0 就是静态帧的位置
    plan.forEach((column, index) => {
      const offset = feedOffset(column, progress);
      if (offset === shownFeed[index]) return;
      shownFeed[index] = offset;
      for (const element of members[index]!) {
        place(
          element,
          offset === 0 ? null : feedTransform(offset, element !== main),
        );
      }
    });

    // 句号
    const drop = periodOffset(progress);
    if (drop !== shownPeriod) {
      shownPeriod = drop;
      place(period, drop === 0 ? null : feedTransform(drop, false));
    }

    // 贴纸先出来，账号名和它下面那层暗随后
    fade(sticker, overlayOpacity(progress, CREATORS_TIMING.sticker));
    const handleOpacity = overlayOpacity(progress, CREATORS_TIMING.handle);
    fade(handle, handleOpacity);
    fade(shade, handleOpacity);

    // 中间那条：过了 0.75 从头播，往回滚过 0.75 停下、回到封面图（ExampleVideo 照这个属性办）
    video.toggleAttribute(SCENE_CUE_ATTRIBUTE, videoCued(progress));
  });

  // 退回静态帧：补的格子拿掉，样式放回去，视频交还给 ExampleVideo 自己的规则
  return () => {
    for (const fill of fills) fill.remove();
    for (const element of moving) restore(element);
    video.removeAttribute(SCENE_CUE_ATTRIBUTE);
  };
});
