// 第 4 屏「一条流」的动效（M-05）。动法照 design/motion.md「04 达人：一条流」，没有小样：
// 0 → 0.6 五列竖屏视频往上快刷、越来越慢，到 0.6 中间那列停在静态帧的位置，中间那条显示封面图；
// 两侧四列另外按这一屏自己的钟一直慢慢往上刷，句号落下以后也不停（#68，用户 12-01 定），可以暂停；
// 0.6 → 0.75 纸色的句号从上方落到中间那条视频的右下角，弹一次落定；
// 0.75 → 1 口播贴纸和账号名出现，中间那条从头开始播放。往回滚原样倒回去，过 0.75 视频停下、回到封面图。
// 位置和透明度的公式在 creators-feed.ts，这里只管写到页面上，而且只写变了的。
// 刷过去的格子是从这一屏已有的同一张图复制出来的，只在动效里有，退回静态帧时拿掉。
// 声音（M-10）：左下角圆点换成全站同一个声音开关；开着时往下滚到句号落定（0.75）响一声「叮」。
// 视频本身永远不出声（ExampleVideo 一直 muted），这里不碰。
// 两侧那两格视频（#78）：和中间那条同一刻（0.75）起让它们播，进没进屏幕由 ExampleVideo 自己看；
// 按了暂停键收回，这两条也停（回到封面图，接着播时从头播）。跟着格子一起往上刷，不另外摆。
//
// 手机上（#99，design/motion.md「手机版 · 04 达人」）12-03 起照桌面：同一个场景、同样多的屏高，
// 用的是手机那一份（[data-phone-feed]）：左、中、右三列快刷，句号从屏幕上方落下，贴纸、账号名淡入，
// 中间那条过了 0.75 播；两侧两列按钟一直往上刷。位置照 creators-feed.ts 的 planPhoneFeed，
// 矮屏上跟着屏高过渡（P-02b）。暂停键在整页一个的圆点旁边，停两侧慢慢刷和中间那条视频；
// 声音开关也是整页那一个，开着时句号落定响一声。两格视频（唇釉、护肤）手机上只显示封面。
import { CREATORS_PAUSE_LABEL, CREATORS_RESUME_LABEL } from '../data/creators';
import { SOUND_TOGGLE_LABEL } from '../data/site';
import { SCENE_CUE_ATTRIBUTE, SCENE_ONLY_ATTRIBUTE } from '../media/video';
import { phoneCorners } from '../phone/corners';
import { measuredShortness, shortCss } from '../phone/short';
import { defineScene, type SceneContext } from '../scenes/define';
import { mountPauseKey } from '../scenes/pause';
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
  dropOffset,
  feedTransform,
  MAIN_FRAME,
  overlayOpacity,
  periodOffset,
  phonePeriodDrop,
  planFeed,
  planPhoneFeed,
  slotOffset,
  videoCued,
} from './creators-feed';

export default defineScene((context) => {
  if (context.layout === 'phone') return mountPhone(context);
  const { sticky, onProgress, createClock } = context;
  const one = <T extends Element>(selector: string): T => {
    const found = sticky.querySelector<T>(selector);
    if (!found) throw new Error(`第 4 屏的画面不全：找不到 ${selector}`);
    return found;
  };
  const statics = [
    ...sticky.querySelectorAll<HTMLElement>('[data-feed-column]'),
  ];
  const main = one<HTMLElement>('[data-feed-main]');
  // 中间那条。两侧那两格也是 ExampleVideo，排在它前面，所以在主视频的框里找
  const video = main.querySelector<HTMLVideoElement>(
    'video[data-example-video]',
  );
  if (!video) throw new Error('第 4 屏的画面不全：中间那条没有视频');
  const sideVideos = [
    ...sticky.querySelectorAll<HTMLVideoElement>(
      `video[${SCENE_ONLY_ATTRIBUTE}]`,
    ),
  ];
  const period = one<HTMLElement>('[data-feed-period]');
  const sticker = one<HTMLElement>('[data-feed-sticker]');
  const handle = one<HTMLElement>('[data-feed-handle]');
  const shade = one<HTMLElement>('[data-feed-shade]');
  const soundDot = one<HTMLElement>('[data-sound-dot]');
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

  // 两侧那两格视频（#78）：句号落定以后、没按暂停时让它们播
  const cueSides = () => {
    const on = videoCued(progress) && !clock.paused;
    for (const side of sideVideos)
      side.toggleAttribute(SCENE_CUE_ATTRIBUTE, on);
  };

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
    cueSides();
  });

  // 两侧四列一直慢慢往上刷（#68）：按这一屏自己的钟走，只在看得见时走，退回静态帧时运行时会停掉它
  clock.onFrame((time) => {
    seconds = time / 1000;
    drawFeed();
  });

  // 声音开关：和首屏是同一个；这一屏是重复出现的那几个之一，对读屏隐藏、不进 Tab 顺序。
  // 放在最后：前面哪一步出错，就不会留下一个没人拿掉的开关
  const unmountToggle = mountSoundToggle(soundDot, sound, SOUND_TOGGLE_LABEL, {
    decorative: true,
  });
  // 暂停键：会一直动下去，所以要能停（docs/scenes.md「要能停下来」）。一直看得见，在左下角圆点右边
  // （src/scenes/pause.ts，#70）。停慢慢刷的那一下和两侧那两格视频（#78），跟着滚动的照常，
  // 中间那条照它自己的规则（和 #70 一样）
  const unmountPause = mountPauseKey(
    soundDot,
    clock,
    { pause: CREATORS_PAUSE_LABEL, resume: CREATORS_RESUME_LABEL },
    { onChange: cueSides },
  );

  // 退回静态帧：补的格子和暂停键拿掉，样式放回去，视频交还给 ExampleVideo 自己的规则，开关换回圆点
  return () => {
    unmountToggle();
    unmountPause();
    for (const fill of fills) fill.remove();
    for (const element of moving) restore(element);
    video.removeAttribute(SCENE_CUE_ATTRIBUTE);
    for (const side of sideVideos) side.removeAttribute(SCENE_CUE_ATTRIBUTE);
  };
});

/** 手机上（767 以下，#99）：手机那一份照桌面动，三列、句号、贴纸、视频、两侧慢慢刷 */
function mountPhone({ sticky, onProgress, createClock }: SceneContext) {
  const root = sticky.querySelector<HTMLElement>('[data-phone-feed]');
  const one = <T extends Element>(selector: string): T => {
    const found = root?.querySelector<T>(selector);
    if (!found) throw new Error(`第 4 屏手机那一份不全：找不到 ${selector}`);
    return found;
  };
  const statics = [
    ...root!.querySelectorAll<HTMLElement>('[data-phone-feed-column]'),
  ];
  const main = one<HTMLElement>('[data-phone-feed-main]');
  const video = main.querySelector<HTMLVideoElement>(
    'video[data-example-video]',
  );
  if (!video) throw new Error('第 4 屏手机那一份不全：中间那条没有视频');
  const period = one<HTMLElement>('[data-phone-feed-period]');
  const sticker = one<HTMLElement>('[data-phone-feed-sticker]');
  const handle = one<HTMLElement>('[data-phone-feed-handle]');
  const shade = one<HTMLElement>('[data-phone-feed-shade]');
  const screen = sticky.querySelector<HTMLElement>('[data-screen]');
  const corners = phoneCorners(sticky.ownerDocument);
  if (!screen || !corners) {
    throw new Error('第 4 屏手机上找不到这一屏或整页一个的圆点');
  }
  // 两侧两列一直慢慢往上刷用的钟。放在改页面之前：要不到钟就整屏退回静态帧，不留半截
  const clock = createClock();
  const view = sticky.ownerDocument.defaultView;

  // 屏高（量这一屏，和 CSS 的 --phone-screen 一样）：矮屏上位置跟着过渡，比 844 高时整列往下挪
  const measure = () => {
    const height = screen.clientHeight;
    return {
      u: measuredShortness(height),
      dy: Math.max(0, height - 844) / 2,
      height,
    };
  };
  let size = measure();
  // 补几格按最多的那种屏高定（844、664、现在这个），之后屏高变了只改位置、不增减格子
  const counts = [
    planPhoneFeed(size.u, size.dy),
    planPhoneFeed(0, 0),
    planPhoneFeed(1, 0),
  ]
    .map((plan) => plan.map((column) => column.fills.length))
    .reduce((most, next) => most.map((count, i) => Math.max(count, next[i]!)));
  let plan = planPhoneFeed(size.u, size.dy, counts);

  const columnOf = (element: HTMLElement) =>
    Number(element.dataset.phoneFeedColumn);

  // 同一张图在手机那一份里的 <picture>：先找同一列的，没有就拿别的列的（反正是糊的）
  const pictureFor = (file: string, column: number): Element => {
    const found = (figures: HTMLElement[]) =>
      figures
        .find(
          (figure) => figure !== main && figure.dataset.phoneFeedImage === file,
        )
        ?.querySelector(':scope > picture');
    const picture =
      found(statics.filter((figure) => columnOf(figure) === column)) ??
      found(statics);
    if (!picture) throw new Error(`第 4 屏手机那一份找不到 ${file} 来补格子`);
    return picture;
  };

  // 往上补的格子：照这一列别的格子复制一个框，离顶写成 844、664 两帧之间跟着 --short-u 走的数
  const fills = plan.flatMap((column) => {
    const template = statics.find(
      (figure) => columnOf(figure) === column.index && figure !== main,
    );
    if (!template)
      throw new Error(`第 4 屏手机那一份第 ${column.index} 列是空的`);
    return column.fills.map((slot) => {
      const figure = template.cloneNode(false) as HTMLElement;
      figure.style.setProperty('--top', shortCss(slot.tall, slot.short));
      figure.dataset.phoneFeedImage = slot.file;
      figure.dataset.phoneFeedTop = String(slot.tall);
      figure.dataset.phoneFeedFill = '';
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

  // 每一格对上排法里的哪一格（按 844 那一帧的离顶认），离顶跟着屏高变
  const all = [...statics, ...fills];
  const slotsOf = () =>
    plan.map((column) =>
      [...column.frames, ...column.fills].map((slot) => ({
        element: all.find(
          (element) =>
            columnOf(element) === column.index &&
            Number(element.dataset.phoneFeedTop) === slot.tall,
        )!,
        top: slot.top,
      })),
    );
  let slots = slotsOf();
  const shownFeed = new Map<HTMLElement, number>();
  let shownPeriod = Number.NaN;
  let progress = 0;
  let seconds = 0;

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
  const drawPeriod = () => {
    const drop = dropOffset(progress, phonePeriodDrop(size.u, size.height));
    if (drop === shownPeriod) return;
    shownPeriod = drop;
    place(period, drop === 0 ? null : feedTransform(drop, false));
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

  // 中间那条：过了 0.75、没按暂停时播（手机上暂停键原来就停它）
  const cueVideo = () =>
    video.toggleAttribute(
      SCENE_CUE_ATTRIBUTE,
      videoCued(progress) && !clock.paused,
    );

  onProgress((next) => {
    progress = next;
    clink(progress);
    drawFeed();
    drawPeriod();
    fade(sticker, overlayOpacity(progress, CREATORS_TIMING.sticker));
    const handleOpacity = overlayOpacity(progress, CREATORS_TIMING.handle);
    fade(handle, handleOpacity);
    fade(shade, handleOpacity);
    cueVideo();
  });

  clock.onFrame((time) => {
    seconds = time / 1000;
    drawFeed();
  });

  // 屏高变了（转屏、窗口拉高拉矮）：按新的屏高重新排，格子不增减
  const remeasure = () => {
    size = measure();
    plan = planPhoneFeed(size.u, size.dy, counts);
    slots = slotsOf();
    shownFeed.clear();
    shownPeriod = Number.NaN;
    drawFeed();
    drawPeriod();
  };
  view?.addEventListener('resize', remeasure);

  // 声音开关、暂停键都是整页那一个圆点旁边的。放在最后：前面哪一步出错，就不会留下没人拿掉的开关
  const unmountToggle = corners.addSoundToggle(sound, SOUND_TOGGLE_LABEL);
  const unmountPause = corners.addPauseKey(
    screen,
    clock,
    { pause: CREATORS_PAUSE_LABEL, resume: CREATORS_RESUME_LABEL },
    cueVideo,
  );

  return () => {
    view?.removeEventListener('resize', remeasure);
    unmountToggle();
    unmountPause();
    for (const fill of fills) fill.remove();
    for (const element of moving) restore(element);
    video.removeAttribute(SCENE_CUE_ATTRIBUTE);
  };
}
