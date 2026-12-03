// 第 2 屏「版本墙：自己翻新」的动效（W-01，#54）。按时间自己播，不绑滚动进度：
// 骨架给一个这一屏自己的钟（src/scenes/clock.ts），固定层六成进了视口时开始走，
// 不在视口里、页面不可见、按了暂停时停住，回来接着走。
// 每一帧什么样由 wall-renew-motion.ts 按时间算；这里只管把它写到页面上，并且只写变了的。
//
// 另外三件事：
// - 图片：第 2、3 轮那两面的图一开始不下载（藏着、延迟加载）。钟开始走（进场一开始）就改成立即加载，
//   每一面的图都下载、解码完了，记下是这一屏的哪个时刻到的；轮到哪一格翻、它的图还没到，这一格先不翻。
// - 暂停：一个一直看得见的暂停键（src/scenes/pause.ts，#70；design/motion.md「要能停下来」），
//   放在左下角计数块的右上角（别的屏放在圆点右边，这一屏那里是计数块的大数字）。
// - 左下角圆点换成全站同一个声音开关（M-10）；这一屏不响。
//
// 手机上（P-02，design/motion.md「手机版 · 02 版本墙」）照桌面播，只换几样：用的是手机那面墙（27 格，PhoneWall.astro），
// 赢家原地放大 1.12 倍，「胜出」在它右上角里面（数记在那面墙的 data-renew 上）；进场的距离按手机画面缩（WALL_PHONE）；
// 翻的时候的透视、抬起来的投影用手机的；声音开关是整页一个的那个圆点。暂停键照旧在计数块里。
import { SOUND_TOGGLE_LABEL } from '../data/site';
import {
  RENEW_PAUSE_LABEL,
  RENEW_RESUME_LABEL,
  RENEW_ROUNDS_CAPTION,
  renewVersionsCaption,
} from '../data/wall';
import { phoneCorners } from '../phone/corners';
import { measuredShortness } from '../phone/short';
import { defineClockScene } from '../scenes/define';
import { mountPauseKey } from '../scenes/pause';
import { mountSoundToggle, sound } from '../scenes/sound';
import { phoneLiveBadgePoint } from '../wall/phone-short';
import type { RenewMotionData } from '../wall/renew';
import {
  badgeTransform,
  createRenewSchedule,
  dimFilter,
  LIFT_SHADOW,
  LIFT_SHADOW_PHONE,
  liftShadow,
  liftTransform,
  planWallRenew,
  renewFrame,
  tickTransform,
  TURN_PERSPECTIVE,
  TURN_PERSPECTIVE_PHONE,
  turnTransform,
  type RenewFrame,
} from './wall-renew-motion';
import {
  flightTransform,
  keyVisualTransform,
  WALL_DESKTOP,
  WALL_PHONE,
  type WallMotionTile,
} from './wall-motion';

/** 模糊变化不到这么多（像素）就不重写 filter（进场，和第 2 屏原来的一样） */
const BLUR_STEP = 0.4;
/** 翻的时候盖在上面、抬起来的赢家盖在更上面（小样的 .t.turn、.t.lift） */
const Z_TURNING = '2';
const Z_LIFTED = '3';

/** 从页面上的一格读出位置、比例、语言：位置在内联样式里，其余在 data-* 上 */
function readTile(element: HTMLElement): WallMotionTile {
  const px = (value: string) => {
    const number = Number.parseFloat(value);
    if (!Number.isFinite(number)) {
      throw new Error(
        `第 2 屏有一格的位置读不出来：${element.outerHTML.slice(0, 200)}`,
      );
    }
    return number;
  };
  const ratio = element.dataset.ratio;
  if (!ratio) throw new Error('第 2 屏有一格没有记比例（data-ratio）');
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

/** 一张图下载、解码完（或者加载失败，不再等它）就调用 done */
function whenImageReady(image: HTMLImageElement, done: () => void): void {
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    done();
  };
  const decode = () => {
    const decoding =
      typeof image.decode === 'function' ? image.decode() : Promise.resolve();
    decoding.then(finish, finish);
  };
  if (image.complete) {
    if (image.naturalWidth > 0) decode();
    else if (image.currentSrc || image.src) finish();
  }
  image.addEventListener('load', decode, { once: true });
  image.addEventListener('error', finish, { once: true });
}

/** 只在值变了的时候写样式 */
class StyleWriter {
  private readonly written = new Map<string, string>();

  constructor(private readonly element: HTMLElement) {}

  set(property: string, value: string): void {
    if (this.written.get(property) === value) return;
    this.written.set(property, value);
    this.element.style.setProperty(property, value);
  }

  forget(): void {
    this.written.clear();
  }
}

/** 页面上找不到就报错：场景写错了，运行时整页退回静态帧 */
function need<T>(element: T | null | undefined, what: string): T {
  if (!element) throw new Error(`第 2 屏的画面不全：找不到${what}`);
  return element;
}

export default defineClockScene(({ sticky, clock, layout }) => {
  const phone = layout === 'phone';
  const live = need(
    sticky.querySelector<HTMLElement>(
      phone ? '[data-phone-wall-live]' : '[data-wall-live]',
    ),
    '动效版的墙',
  );
  const badge = need(
    sticky.querySelector<HTMLElement>(
      phone ? '[data-phone-wall-badge]' : '[data-wall-badge]',
    ),
    '「胜出」标签',
  );
  const corners = phone ? phoneCorners(sticky.ownerDocument) : null;
  const perspective = phone ? TURN_PERSPECTIVE_PHONE : TURN_PERSPECTIVE;
  const shadowSpec = phone ? LIFT_SHADOW_PHONE : LIFT_SHADOW;
  const value = need(
    sticky.querySelector<HTMLElement>('[data-counter-value]'),
    '计数块的数字',
  );
  const caption = need(
    [...sticky.querySelectorAll<HTMLElement>('[data-counter-line]')][1],
    '计数块的第二行',
  );
  const counter = need(value.closest<HTMLElement>('section'), '计数块');
  const soundDot = need(
    sticky.querySelector<HTMLElement>('[data-sound-dot]'),
    '左下角圆点',
  );
  const data = JSON.parse(
    live.dataset.renew ?? 'null',
  ) as RenewMotionData | null;
  if (!data) throw new Error('第 2 屏的墙上没有记动效要读的数（data-renew）');

  // 矮屏（P-02b）：手机那面墙整面缩了，动效版的「胜出」跟着那一格的右上角挪（标签不缩）。
  // 屏高量固定层（和 CSS 的 --phone-screen 一样，比 664 矮时是 664），窗口大小变了再量
  const view = sticky.ownerDocument.defaultView;
  let shortU = phone ? measuredShortness(sticky.clientHeight) : 0;
  const remeasure = () => {
    shortU = measuredShortness(sticky.clientHeight);
  };
  if (phone) view?.addEventListener('resize', remeasure);
  const badgePoint = (point: { right: number; top: number }) =>
    phone && data.phone
      ? phoneLiveBadgePoint(
          data.phone.short,
          data.phone.badgeInset,
          shortU,
          point,
        )
      : point;

  const tiles = [...live.querySelectorAll<HTMLElement>(':scope > [data-tile]')];
  const faces = tiles.map((tile) => [
    ...tile.querySelectorAll<HTMLElement>(':scope > [data-face]'),
  ]);
  const shades = tiles.map((tile) =>
    tile.querySelector<HTMLElement>(':scope > [data-shade]'),
  );
  if (
    tiles.length === 0 ||
    faces.some((list) => list.length !== data.winners.length) ||
    shades.some((shade) => !shade)
  ) {
    throw new Error('第 2 屏的墙不全：每格要有三面和一层压暗的薄片');
  }

  const plan = planWallRenew(
    tiles.map(readTile),
    data.winners,
    data.timing,
    phone ? WALL_PHONE : WALL_DESKTOP,
  );

  // ---- 图片：每一面的图什么时候到齐（这一屏自己的时间） ----
  const readyAt = faces.map((list) =>
    list.map((): number | undefined => undefined),
  );
  faces.forEach((list, tile) =>
    list.forEach((face, index) => {
      const images = [...face.querySelectorAll('img')];
      let left = images.length;
      if (left === 0) {
        readyAt[tile]![index] = -Infinity;
        return;
      }
      for (const image of images) {
        whenImageReady(image, () => {
          left -= 1;
          if (left === 0) readyAt[tile]![index] = clock.time;
        });
      }
    }),
  );
  const schedule = createRenewSchedule(
    plan,
    (tile, face) => readyAt[tile]?.[face],
  );

  // 进场一开始就预取：藏着的那两面的图改成立即加载
  const lazyImages = faces
    .flatMap((list) => list.slice(1))
    .flatMap((face) => [...face.querySelectorAll('img')]);
  const stillLoading = lazyImages.map((image) => image.getAttribute('loading'));
  clock.onStart(() => {
    for (const image of lazyImages) image.loading = 'eager';
  });

  // ---- 写到页面上 ----
  const stillTileStyles = tiles.map((tile) => tile.getAttribute('style') ?? '');
  const stillBadgeStyle = badge.getAttribute('style');
  const stillBadgeClass = badge.className;
  const stillValue = value.textContent;
  const stillCaption = caption.textContent;
  const stillValueStyle = value.getAttribute('style');
  const stillCaptionStyle = caption.getAttribute('style');

  const tileStyles = tiles.map((tile) => new StyleWriter(tile));
  const shadeStyles = shades.map((shade) => new StyleWriter(shade!));
  const badgeStyle = new StyleWriter(badge);
  const valueStyle = new StyleWriter(value);
  const captionStyle = new StyleWriter(caption);
  const shownFaces = faces.map(() => 0);
  const blurs = tiles.map(() => 0);
  let inEntrance: boolean | undefined;
  let shownValue = '';
  let shownCaption = '';
  let badgeInk: boolean | undefined;

  const restoreTile = (index: number) => {
    tiles[index]!.setAttribute('style', stillTileStyles[index]!);
    tileStyles[index]!.forget();
  };

  const showFace = (tile: number, face: number) => {
    if (shownFaces[tile] === face) return;
    faces[tile]!.forEach((element, index) => {
      element.hidden = index !== face;
    });
    shownFaces[tile] = face;
  };

  function drawEntrance(frame: RenewFrame) {
    const entrance = frame.entrance!;
    const key = plan.entrance.keyVisual;
    const keyStyle = tileStyles[key]!;
    keyStyle.set(
      'transform',
      entrance.keyVisual ? keyVisualTransform(entrance.keyVisual) : '',
    );
    entrance.flights.forEach((pose, k) => {
      const index = plan.entrance.flights[k]!.tile;
      const style = tileStyles[index]!;
      if (pose.state === 'hidden') {
        style.set('visibility', 'hidden');
        return;
      }
      style.set('visibility', '');
      if (pose.state === 'settled') {
        style.set('opacity', '');
        style.set('transform', '');
        style.set('filter', '');
        style.set('will-change', '');
        blurs[index] = 0;
        return;
      }
      style.set('will-change', 'transform, opacity, filter');
      style.set('opacity', String(pose.opacity));
      style.set('transform', flightTransform(pose));
      if (Math.abs(pose.blur - blurs[index]!) > BLUR_STEP || pose.blur === 0) {
        style.set(
          'filter',
          pose.blur > 0 ? `blur(${pose.blur.toFixed(1)}px)` : '',
        );
        blurs[index] = pose.blur;
      }
    });
  }

  function drawWall(frame: RenewFrame) {
    frame.tiles.forEach((pose, index) => {
      const style = tileStyles[index]!;
      const lifted = frame.lift?.index === index ? frame.lift : null;
      showFace(index, pose.face);
      style.set(
        'transform',
        lifted
          ? liftTransform(lifted)
          : pose.turn
            ? turnTransform(pose.turn, perspective)
            : '',
      );
      style.set(
        'transform-origin',
        lifted ? lifted.winner.transformOrigin : '',
      );
      style.set(
        'box-shadow',
        lifted ? liftShadow(lifted.shadow, shadowSpec) : '',
      );
      style.set('z-index', lifted ? Z_LIFTED : pose.turn ? Z_TURNING : '');
      style.set('filter', dimFilter(pose.dim));
      shadeStyles[index]!.set(
        'opacity',
        pose.turn ? pose.turn.shade.toFixed(3) : '0',
      );
    });

    if (frame.badge) {
      if (badgeInk !== frame.badge.ink) {
        badge.classList.toggle('ink', frame.badge.ink);
        badgeInk = frame.badge.ink;
      }
      const point = badgePoint(frame.badge);
      badgeStyle.set('left', `${point.right}px`);
      badgeStyle.set('top', `${point.top}px`);
      badgeStyle.set('opacity', frame.badge.opacity.toFixed(3));
      badgeStyle.set('transform', badgeTransform(frame.badge.pop));
    } else {
      badgeStyle.set('opacity', '0');
    }
  }

  function drawCounter(frame: RenewFrame) {
    const { counter } = frame;
    const round = String(counter.round);
    if (round !== shownValue) {
      value.textContent = round;
      shownValue = round;
    }
    valueStyle.set('transform', tickTransform(counter.tick));
    valueStyle.set('opacity', counter.tick >= 1 ? '' : counter.tick.toFixed(3));

    const text =
      counter.caption.kind === 'versions'
        ? renewVersionsCaption(counter.caption.versions)
        : RENEW_ROUNDS_CAPTION;
    if (text !== shownCaption) {
      caption.textContent = text;
      shownCaption = text;
    }
    captionStyle.set(
      'opacity',
      counter.captionOpacity >= 1 ? '' : counter.captionOpacity.toFixed(3),
    );
  }

  clock.onFrame((time) => {
    const frame = renewFrame(plan, schedule, time);
    const entering = frame.entrance !== null;
    if (entering !== inEntrance) {
      // 进场和循环之间换：样式先放回原样，墙进场时保留 3D、之后是平的
      tiles.forEach((_, index) => restoreTile(index));
      live.toggleAttribute('data-wall-flat', !entering);
      inEntrance = entering;
    }
    if (entering) drawEntrance(frame);
    else drawWall(frame);
    drawCounter(frame);
  });

  // 声音开关：和首屏是同一个；这一屏是重复出现的那几个之一，对读屏隐藏、不进 Tab 顺序。
  // 放在最后：前面哪一步出错，就不会留下一个没人拿掉的开关
  // 手机上圆点整页一个：开关放在那个圆点上（全站一个声音，几屏都要也只放一个）
  const unmountToggle = corners
    ? corners.addSoundToggle(sound, SOUND_TOGGLE_LABEL)
    : mountSoundToggle(soundDot, sound, SOUND_TOGGLE_LABEL, {
        decorative: true,
      });
  // 暂停键（#70）：一直看得见。左下角圆点右边是计数块的大数字，所以放进计数块的右上角。按下停钟，再按接着走
  const unmountPause = mountPauseKey(
    soundDot,
    clock,
    { pause: RENEW_PAUSE_LABEL, resume: RENEW_RESUME_LABEL },
    { inside: counter },
  );

  // 退回静态帧：样式、文字、藏着的面都放回去，暂停键拿掉，开关换回圆点
  return () => {
    view?.removeEventListener('resize', remeasure);
    unmountToggle();
    unmountPause();
    tiles.forEach((_, index) => {
      restoreTile(index);
      showFace(index, 0);
    });
    shades.forEach((shade) => shade!.removeAttribute('style'));
    lazyImages.forEach((image, index) =>
      restoreAttribute(image, 'loading', stillLoading[index]!),
    );
    live.removeAttribute('data-wall-flat');
    badge.className = stillBadgeClass;
    restoreAttribute(badge, 'style', stillBadgeStyle);
    value.textContent = stillValue;
    caption.textContent = stillCaption;
    restoreAttribute(value, 'style', stillValueStyle);
    restoreAttribute(caption, 'style', stillCaptionStyle);
  };
});

function restoreAttribute(
  element: Element,
  name: string,
  value: string | null,
) {
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}
