// 第 4 屏「一条流」的动效（M-05）。动法照 design/motion.md「04 达人：一条流」，没有小样：
// 0 → 0.6 五列竖屏视频往上快刷、越来越慢，到 0.6 中间那列停在静态帧的位置，中间那条显示封面图；
// 两侧四列另外按这一屏自己的钟一直慢慢往上刷，句号落下以后也不停（#68，用户 12-01 定），可以暂停；
// 0.6 → 0.75 纸色的句号从上方落到中间那条视频的右下角，弹一次落定；
// 0.75 → 1 口播贴纸和账号名出现，中间那条从头开始播放。往回滚原样倒回去，过 0.75 视频停下、回到封面图。
// 位置和透明度的公式在 creators-feed.ts，这里只管写到页面上，而且只写变了的。
// 刷过去的格子是从这一屏已有的同一张图复制出来的，只在动效里有，退回静态帧时拿掉。
// 声音（M-10）：左下角圆点换成全站同一个声音开关；开着时往下滚到句号落定（0.75）响一声「叮」。
// 视频本身永远不出声（ExampleVideo 一直 muted），这里不碰。
import { CREATORS_PAUSE_LABEL, CREATORS_RESUME_LABEL } from '../data/creators';
import { SOUND_TOGGLE_LABEL } from '../data/site';
import { SCENE_CUE_ATTRIBUTE } from '../media/video';
import { defineScene } from '../scenes/define';
import {
  cueOnScroll,
  DOT_CLINK,
  inViewport,
  mountSoundToggle,
  sound,
} from '../scenes/sound';
import {
  CREATORS_CLINK,
  CREATORS_TIMING,
  feedTransform,
  MAIN_FRAME,
  overlayOpacity,
  periodOffset,
  planFeed,
  slotOffset,
  videoCued,
} from './creators-feed';

export default defineScene(({ sticky, onProgress, createClock }) => {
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
  const soundDot = one<HTMLElement>('[data-sound-dot]');
  const caption = one<HTMLElement>('[data-feed-caption]');
  // 两侧四列一直慢慢往上刷用的钟（#68）。放在改页面之前：要不到钟就整屏退回静态帧，不留半截
  const clock = createClock();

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

  // 每一列的格子，和它在静态帧里的顶边（主视频的框没写行内的 top，位置在 MAIN_FRAME）
  const slots = plan.map((column) =>
    [...statics, ...fills]
      .filter((element) => columnOf(element) === column.index)
      .map((element) => ({
        element,
        top: element === main ? MAIN_FRAME.top : parseFloat(element.style.top),
      })),
  );
  const shownFeed = new Map<HTMLElement, number>();
  let shownPeriod = Number.NaN;
  let progress = 0;
  let seconds = 0;

  // 五列：按进度往下错开，两侧四列再按时间往上走（#68）。0 就是静态帧的位置，只写变了的
  const drawFeed = () => {
    plan.forEach((column, index) => {
      for (const { element, top } of slots[index]!) {
        const offset = slotOffset(column, top, progress, seconds);
        if (shownFeed.get(element) === offset) continue;
        shownFeed.set(element, offset);
        place(
          element,
          offset === 0 ? null : feedTransform(offset, element !== main),
        );
      }
    });
  };
  const shownOpacity = new Map<HTMLElement, number>();

  const fade = (element: HTMLElement, opacity: number) => {
    if (shownOpacity.get(element) === opacity) return;
    shownOpacity.set(element, opacity);
    if (opacity === 1) restore(element);
    else element.style.opacity = String(opacity);
  };

  const clink = cueOnScroll(sound, { ...CREATORS_CLINK, ...DOT_CLINK }, () =>
    inViewport(sticky),
  );

  onProgress((next) => {
    progress = next;
    // 句号落定响一声。要量固定层在不在窗口里（只在开着声音、正好滚过的那一下才量），放在改样式之前
    clink(progress);

    drawFeed();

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

  // 两侧四列一直慢慢往上刷（#68）：按这一屏自己的钟走，只在看得见时走，退回静态帧时运行时会停掉它
  clock.onFrame((time) => {
    seconds = time / 1000;
    drawFeed();
  });

  // 暂停按钮：会一直动下去，所以要能停（docs/scenes.md「按时间自己播的一屏」）。放在左下角那一块里，
  // 平时看不见，键盘聚焦到它时才显示。只停慢慢刷的那一下，跟着滚动的照常
  const pause = caption.ownerDocument.createElement('button');
  pause.type = 'button';
  pause.className = 'feed-pause';
  const pauseLabel = () =>
    clock.paused ? CREATORS_RESUME_LABEL : CREATORS_PAUSE_LABEL;
  pause.textContent = pauseLabel();
  pause.addEventListener('click', () => {
    if (clock.paused) clock.resume();
    else clock.pause();
    pause.textContent = pauseLabel();
  });
  caption.append(pause);

  // 声音开关：和首屏是同一个；这一屏是重复出现的那几个之一，对读屏隐藏、不进 Tab 顺序。
  // 放在最后：前面哪一步出错，就不会留下一个没人拿掉的开关
  const unmountToggle = mountSoundToggle(soundDot, sound, SOUND_TOGGLE_LABEL, {
    decorative: true,
  });

  // 退回静态帧：补的格子和暂停按钮拿掉，样式放回去，视频交还给 ExampleVideo 自己的规则，开关换回圆点
  return () => {
    unmountToggle();
    pause.remove();
    for (const fill of fills) fill.remove();
    for (const element of moving) restore(element);
    video.removeAttribute(SCENE_CUE_ATTRIBUTE);
  };
});
