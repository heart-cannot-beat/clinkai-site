// 产品页第 2 屏（ClinkAI Ads）的动效（#56）：一圈自己转，也可以用手转。
// 按时间自己播，不绑滚动进度：骨架给一个这一屏自己的钟（src/scenes/clock.ts），这一屏六成进了视口开始走，
// 不在视口里、页面不可见、按了暂停时停住，回来接着走。
// 转了几格、哪个亮着由 ads-ring-motion.ts 的 RingTurner 算；位置 → 样子由 ads-ring.ts 算；
// 这里只管接手的动作、把样式写到页面上（只写变了的）。
//
// 用手转（design/motion.md「用手转」）：在这一圈上按住左右拖、点旁边的产品、键盘上的「上一个产品」「下一个产品」。
// 用指针事件写，鼠标和触屏一套；竖着划交给页面滚动（touch-action: pan-y，样式在 ProductsAdsScreen.astro）。
// 按了暂停以后只是不再自己转：钟停了，手的动作由这里另外推时间（只推到这一下动作走完）。
//
// 手机上（P-02，design/motion.md「手机版 · 产品页第 2 屏」）照桌面自己转、能用手转，只换几样：
// 用的是手机那一圈（[data-phone-ring]），位置是桌面那张表缩到 0.723 倍（ringPhonePose），不加模糊；
// 手每移 215px 转一格；静态帧里藏着的那四叠放出来；下面七个小圆点跟着中间那个产品换，
// 换的那一刻和中间那叠亮起来同时；暂停键在整页一个的圆点旁边。说明一直是手机那一句（能左右滑）。
import {
  ADS_NEXT_LABEL,
  ADS_PREVIOUS_LABEL,
  ADS_RING_LIVE_LABEL,
  ADS_RING_PHONE_LABEL,
} from '../data/products';
import { measuredShortness } from '../phone/short';
import { defineClockScene } from '../scenes/define';
import {
  RING_PRODUCTS,
  ringFanTransform,
  ringPhoneDragStep,
  ringPhonePose,
  ringPhoneStackStyle,
  ringPlaceOf,
  ringPose,
  ringStackStyle,
  ringTagStyle,
} from './ads-ring';
import {
  RING_DRAG_STEP,
  RING_DRAG_THRESHOLD,
  RING_TIMING,
  RingTurner,
} from './ads-ring-motion';
import {
  mountScreenControls,
  need,
  restoreAttribute,
  StyleWriter,
} from './stage';

/** 画布的宽：拖了多少像素先除掉画布的缩放（手机那一圈就是 390 宽，不缩放） */
const CANVAS_WIDTH = { desktop: 1440, phone: 390 } as const;
/** 两帧之间最多算多少毫秒（和钟一样） */
const MAX_STEP = 50;

const round3 = (value: number) => Math.round(value * 1000) / 1000;

export default defineClockScene(({ sticky, clock, layout }) => {
  const phone = layout === 'phone';
  const ring = need(
    sticky.querySelector<HTMLElement>(
      phone ? '[data-phone-ring]' : '[data-ring]',
    ),
    '那一圈',
  );
  const window = need(ring.ownerDocument.defaultView, '窗口');
  const count = RING_PRODUCTS.length;
  // 矮屏（P-02b）：手机那一圈的倍数、中心、手滑多远转一格跟着屏高过渡。屏高量固定层，窗口大小变了再量、重画
  let shortU = phone ? measuredShortness(sticky.clientHeight) : 0;
  const stackStyle = (place: number) =>
    phone
      ? ringPhoneStackStyle(ringPhonePose(place, shortU), shortU)
      : ringStackStyle(ringPose(place));
  let dragStep = phone ? ringPhoneDragStep(shortU) : RING_DRAG_STEP;
  const remeasure = () => {
    shortU = measuredShortness(sticky.clientHeight);
    dragStep = ringPhoneDragStep(shortU);
    draw();
  };
  if (phone) window.addEventListener('resize', remeasure);

  // 手机：静态帧里屏幕外的那四叠藏着（不下载图）；场景建好以后样式把它们放出来（ProductsAdsScreen.astro）
  // 手机：七个小圆点，中间那个产品对应的是纸色
  const dots = phone
    ? [...sticky.querySelectorAll<HTMLElement>('[data-ring-dots] > *')]
    : [];
  const dotsStill = dots.map((dot) => dot.className);
  let dotOn: number | null = null;

  // 每个产品在两层里各有一叠：下面一层是后面的版本，上面一层是胜出的和标签
  const stacks = [...ring.querySelectorAll<HTMLElement>('[data-ring-stack]')];
  const stacksOf = RING_PRODUCTS.map((_, index) =>
    stacks
      .filter((stack) => stack.dataset.ringStack === String(index))
      .map((stack) => new StyleWriter(stack)),
  );
  const fansOf = RING_PRODUCTS.map((_, index) =>
    (['left', 'right'] as const).map(
      (side) =>
        new StyleWriter(
          need(
            stacksOf[index]![0]?.element.querySelector<HTMLElement>(
              `[data-ring-fan="${side}"]`,
            ),
            `第 ${index + 1} 个产品后面${side === 'left' ? '左边' : '右边'}那张`,
          ),
        ),
    ),
  );
  const tagOf = RING_PRODUCTS.map(
    (_, index) =>
      new StyleWriter(
        need(
          stacksOf[index]![1]?.element.querySelector<HTMLElement>(
            '[data-ring-tag]',
          ),
          `第 ${index + 1} 个产品的「胜出」标签`,
        ),
      ),
  );
  if (stacksOf.some((list) => list.length !== 2)) {
    throw new Error('第 2 屏的一圈不全：每个产品要在两层里各有一叠');
  }
  const writers = [...stacksOf.flat(), ...fansOf.flat(), ...tagOf];

  const turner = new RingTurner();
  /** 这一圈自己的时间：钟在走时跟着钟；按了暂停以后用手转，由下面的 handLoop 推 */
  let now = 0;

  function draw() {
    // 小圆点：换的那一刻和中间那叠亮起来同时（转的时候没有哪个亮着，圆点先不动）
    const lit = turner.lit;
    if (lit !== null && lit !== dotOn) {
      dots.forEach((dot, index) => dot.classList.toggle('on', index === lit));
      dotOn = lit;
    }
    for (let index = 0; index < count; index += 1) {
      const style = stackStyle(ringPlaceOf(index, turner.turned));
      for (const stack of stacksOf[index]!) {
        stack.set('transform', style.transform);
        stack.set('filter', style.filter);
        stack.set('z-index', style.zIndex);
      }
      const light = turner.light(index, now);
      const fan = round3(light.fan);
      fansOf[index]![0]!.set('transform', ringFanTransform('left', fan));
      fansOf[index]![1]!.set('transform', ringFanTransform('right', fan));
      const tag = ringTagStyle(light.tagScale, light.tagOpacity);
      tagOf[index]!.set('transform', tag.transform);
      tagOf[index]!.set('opacity', tag.opacity);
    }
  }

  let lastClock = clock.time;
  clock.onFrame((time) => {
    now += time - lastClock;
    lastClock = time;
    turner.update(now, true);
    draw();
  });

  // ---- 钟没在走（按了暂停、还没开始）时，手的动作自己推时间，推到这一下动作走完为止 ----
  let handUntil = -Infinity;
  let handFrame = 0;
  let handLast: number | null = null;
  const handLoop = (stamp: number) => {
    handFrame = 0;
    if (clock.running) {
      handLast = null;
      return;
    }
    const step =
      handLast === null ? 0 : Math.min(MAX_STEP, Math.max(0, stamp - handLast));
    handLast = stamp;
    now += step;
    turner.update(now, false);
    draw();
    if (turner.dragging || now < handUntil) {
      handFrame = window.requestAnimationFrame(handLoop);
    } else {
      handLast = null;
    }
  };
  const handMoved = () => {
    handUntil = turner.settledAt(now);
    draw();
    if (!clock.running && handFrame === 0) {
      handLast = null;
      handFrame = window.requestAnimationFrame(handLoop);
    }
  };

  // ---- 拖、点 ----
  const scale = () =>
    ring.getBoundingClientRect().width / CANVAS_WIDTH[layout] || 1;
  let pointer: {
    id: number;
    x0: number;
    y0: number;
    lastX: number;
    lastT: number;
    velocity: number;
  } | null = null;

  const onDown = (event: PointerEvent) => {
    if (event.button > 0) return;
    pointer = {
      id: event.pointerId,
      x0: event.clientX,
      y0: event.clientY,
      lastX: event.clientX,
      lastT: event.timeStamp,
      velocity: 0,
    };
  };

  const onMove = (event: PointerEvent) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const dx = event.clientX - pointer.x0;
    const dy = event.clientY - pointer.y0;
    if (!turner.dragging) {
      if (Math.hypot(dx, dy) < RING_DRAG_THRESHOLD) return;
      // 先动起来的方向以竖向为主：这一次不接手，交给页面滚动
      if (Math.abs(dy) > Math.abs(dx)) {
        pointer = null;
        return;
      }
      turner.startDrag(now);
      pointer.x0 = event.clientX;
      ring.classList.add('dragging');
      try {
        ring.setPointerCapture(pointer.id);
      } catch {
        // 指针已经不在了：照样拖，松手时由 window 上的监听收尾
      }
    }
    const elapsed = Math.max(1, event.timeStamp - pointer.lastT);
    pointer.velocity =
      0.7 * pointer.velocity +
      (0.3 * (event.clientX - pointer.lastX)) / elapsed;
    pointer.lastX = event.clientX;
    pointer.lastT = event.timeStamp;
    turner.dragBy((event.clientX - pointer.x0) / scale() / dragStep);
    handMoved();
  };

  const onUp = (event: PointerEvent) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const { velocity } = pointer;
    pointer = null;
    if (turner.dragging) {
      ring.classList.remove('dragging');
      turner.endDrag(
        ((velocity / scale()) * RING_TIMING.fling) / dragStep,
        now,
      );
      handMoved();
      return;
    }
    // 没有拖动的一次点击：点在哪个产品上（胜出的那张或它后面的版本都算），它转到中间
    if (event.type !== 'pointerup') return;
    const target = event.target as Element | null;
    const stack = target?.closest?.<HTMLElement>('[data-ring-stack]');
    if (!stack || !ring.contains(stack)) return;
    if (turner.bringToMiddle(Number(stack.dataset.ringStack), now)) {
      handMoved();
    }
  };

  ring.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  // ---- 读屏：动效版的说明 ----
  const stillLabel = ring.getAttribute('aria-label');
  ring.setAttribute(
    'aria-label',
    phone ? ADS_RING_PHONE_LABEL : ADS_RING_LIVE_LABEL,
  );

  // ---- 键盘：上一个、下一个产品，暂停（平时看不见，聚焦时才显示） ----
  const unmountControls = mountScreenControls(
    sticky,
    clock,
    [
      {
        label: ADS_PREVIOUS_LABEL,
        onPress: () => {
          turner.step(-1, now);
          handMoved();
        },
      },
      {
        label: ADS_NEXT_LABEL,
        onPress: () => {
          turner.step(1, now);
          handMoved();
        },
      },
    ],
    // 刚按下暂停时手的动作还没走完：接着推完
    () => {
      if (now < handUntil) handMoved();
    },
    layout,
  );

  // 退回静态帧：样式、说明放回去，按钮和监听拿掉
  return () => {
    window.removeEventListener('resize', remeasure);
    if (handFrame) window.cancelAnimationFrame(handFrame);
    unmountControls();
    ring.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    ring.classList.remove('dragging');
    restoreAttribute(ring, 'aria-label', stillLabel);
    for (const writer of writers) writer.restore();
    dots.forEach((dot, index) => {
      dot.className = dotsStill[index]!;
    });
  };
});
