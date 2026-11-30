// 把星图的每一帧（star-map-motion.ts 算的）写到页面上，并管着「和滚动无关、一直在动的」那部分：
// 这一屏在视口里、页面可见时，用 requestAnimationFrame 一帧一帧跑；离开视口或页面藏起来就停。
// 只在动效模式下由场景模块 products-creators.scene.ts 调用。
//
// 页面上原来的 HTML 就是静态帧，这里在它上面改：
// - SVG 里的线、点、椭圆改属性；头像和账号名那一块只用 transform 移动和缩放，不改字号。
// - 位置都按「和落定后的那一帧差多少」来写：进度 1、鼠标不动时，改过的地方全部回到原样。
// - 动效里才有的东西（头像外的小圈、沿线回来的小点、两层星空）在这里加，收尾时拿掉。
// - 状态文字：读屏读的是原来那一份（落定后的状态，只是看不见了）；看得见的是复制出来的一份，
//   对读屏隐藏，跟着进度换。进场过程中读屏不会跟着念。
// 收尾（退回静态帧）时，改过的属性、样式、类名一律放回原样。
import {
  CREATORS,
  LINK_STYLES,
  MINOR_STARS,
  SKY_STARS,
  SKY_TWINKLE,
  STATUS_LABELS,
  type CreatorStatus,
} from './star-map';
import {
  clamp01,
  easeOut,
  POINTER_AT_REST,
  SETTLED_FRAME,
  starMapFrame,
  type Pointer,
  type StarMapFrame,
} from './star-map-motion';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** 页面上给这一屏找东西用的标记（ProductsCreatorsScreen.astro） */
export const STAR_MAP_PARTS = {
  sky: '[data-sky]',
  skyLine: '[data-sky-line]',
  skyStar: '[data-sky-star]',
  orbit: '[data-orbit]',
  orbitName: '[data-orbit-name]',
  minorLine: '[data-minor-line]',
  minorStar: '[data-minor-star]',
  link: '[data-link]',
  brandDot: '[data-brand-dot]',
  creator: '[data-creator]',
  avatar: '[data-avatar]',
  label: '[data-label]',
  status: '[data-status]',
  hint: '[data-hint]',
} as const;

/** 一直在动的那部分在跑时，记在固定层上：星空的闪靠它开关（CSS 动画） */
export const STAR_MAP_LIVE_ATTRIBUTE = 'data-star-map-live';
/** 动效里复制出来、跟着进度换的那份状态 */
export const ANIMATED_STATUS_ATTRIBUTE = 'data-status-animated';
/** 闪的小点 */
export const TWINKLE_CLASS = 'twinkle';
/** 原来那份状态：看不见，读屏还读得到 */
const VISUALLY_HIDDEN_CLASS = 'visually-hidden';

/** 场景刚建好时，达人轻摆、星空上下浮从 0 升到原来的幅度用几秒 */
const AMBIENT_FADE_IN = 1.5;
/** 鼠标：每一帧（按 60 帧算）朝目标走 6%（小样的 .06） */
const POINTER_EASE = 0.06;
/** 两帧之间最多算多少秒：标签页切回来时不会一下转出一大截 */
const MAX_STEP = 0.1;

/** 浏览器里的几样东西，测试时换成假的 */
export interface StageEnvironment {
  requestFrame(callback: (now: number) => void): number;
  cancelFrame(handle: number): void;
  /** 这一屏进出视口时通知；返回停止观察的函数 */
  watchViewport(
    target: Element,
    onChange: (inView: boolean) => void,
  ): () => void;
  /** 页面切到后台、切回来时通知；返回停止观察的函数 */
  watchPage(onChange: (visible: boolean) => void): () => void;
  pageVisible(): boolean;
  viewportSize(): { width: number; height: number };
}

export function browserEnvironment(
  window: Window & typeof globalThis,
): StageEnvironment {
  const { document } = window;
  return {
    requestFrame: (callback) => window.requestAnimationFrame(callback),
    cancelFrame: (handle) => window.cancelAnimationFrame(handle),
    watchViewport(target, onChange) {
      // 很老的浏览器没有 IntersectionObserver：当它一直在视口里
      if (typeof window.IntersectionObserver !== 'function') {
        onChange(true);
        return () => {};
      }
      const observer = new window.IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (entry) onChange(entry.isIntersecting);
      });
      observer.observe(target);
      return () => observer.disconnect();
    },
    watchPage(onChange) {
      const listener = () => onChange(document.visibilityState === 'visible');
      document.addEventListener('visibilitychange', listener);
      return () => document.removeEventListener('visibilitychange', listener);
    },
    pageVisible: () => document.visibilityState === 'visible',
    viewportSize: () => ({
      width: window.innerWidth,
      height: window.innerHeight,
    }),
  };
}

/**
 * 数字写进属性：按位数取整，去掉多余的 0（181.0 写成 181，和静态帧的写法一样）。
 * SVG 里的位置、半径照小样和静态帧取到一位小数，明暗取到两位：进度 1 时写出来的就是静态帧里的值
 */
const fmt = (value: number, digits = 2): string =>
  String(Number(value.toFixed(digits)) + 0);

const near = (a: number, b: number, epsilon = 0.005): boolean =>
  Math.abs(a - b) < epsilon;

/**
 * 改属性、改样式的小账本：同一个值不重复写；第一次改一个元素时记下它原来的样子，收尾时放回去。
 */
class Writer {
  private readonly attributes = new Map<Element, Map<string, string | null>>();
  private readonly styles = new Map<HTMLElement | SVGElement, string | null>();
  private readonly written = new Map<Element, Map<string, string | null>>();

  private changed(element: Element, key: string, value: string | null) {
    let values = this.written.get(element);
    if (!values) this.written.set(element, (values = new Map()));
    if (values.has(key) && values.get(key) === value) return false;
    values.set(key, value);
    return true;
  }

  /** 改一个属性；null 是去掉 */
  attr(element: Element, name: string, value: string | null): void {
    if (!this.changed(element, `@${name}`, value)) return;
    let originals = this.attributes.get(element);
    if (!originals) this.attributes.set(element, (originals = new Map()));
    if (!originals.has(name)) originals.set(name, element.getAttribute(name));
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }

  /** 改一项内联样式；空字符串是去掉 */
  style(element: HTMLElement | SVGElement, name: string, value: string): void {
    if (!this.changed(element, name, value)) return;
    if (!this.styles.has(element)) {
      this.styles.set(element, element.getAttribute('style'));
    }
    if (value === '') element.style.removeProperty(name);
    else element.style.setProperty(name, value);
  }

  /** 改过的全部放回原样 */
  restore(): void {
    const put = (element: Element, name: string, value: string | null) => {
      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, value);
    };
    for (const [element, original] of this.styles) {
      put(element, 'style', original);
    }
    for (const [element, originals] of this.attributes) {
      for (const [name, value] of originals) put(element, name, value);
    }
    this.styles.clear();
    this.attributes.clear();
    this.written.clear();
  }
}

function all<T extends Element>(root: ParentNode, selector: string): T[] {
  return [...root.querySelectorAll<T>(selector)];
}

function one<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`星图里找不到 ${selector}`);
  return found;
}

function expectCount(list: unknown[], count: number, what: string) {
  if (list.length !== count) {
    throw new Error(
      `星图里的${what}应该有 ${count} 个，找到 ${list.length} 个`,
    );
  }
}

interface CreatorParts {
  link: SVGPathElement;
  avatar: HTMLElement;
  label: HTMLElement;
  /** 复制出来、看得见、跟着进度换的状态 */
  status: HTMLElement;
  statusTag: HTMLElement;
  statusText: Text;
  halo: SVGCircleElement;
}

export interface StarMapStage {
  /** 滚动进度变了 */
  setProgress(progress: number): void;
  /** 退回静态帧：停掉、拿掉加的东西、改过的放回原样 */
  destroy(): void;
}

/** 在这一屏的固定层上把星图接上动效 */
export function mountStarMap(
  sticky: HTMLElement,
  environment: StageEnvironment,
): StarMapStage {
  const document = sticky.ownerDocument;
  const writer = new Writer();
  const added: Element[] = [];
  const undo: (() => void)[] = [];

  // —— 找齐页面上的东西 ——
  const sky = one<SVGGElement>(sticky, STAR_MAP_PARTS.sky);
  const skyLines = all<SVGElement>(sky, STAR_MAP_PARTS.skyLine);
  const skyStars = all<SVGCircleElement>(sky, STAR_MAP_PARTS.skyStar);
  const orbits = all<SVGEllipseElement>(sticky, STAR_MAP_PARTS.orbit);
  const names = all<HTMLElement>(sticky, STAR_MAP_PARTS.orbitName);
  const minorLines = all<SVGPathElement>(sticky, STAR_MAP_PARTS.minorLine);
  const minorStars = all<SVGCircleElement>(sticky, STAR_MAP_PARTS.minorStar);
  const links = all<SVGPathElement>(sticky, STAR_MAP_PARTS.link);
  const brandDot = one<SVGCircleElement>(sticky, STAR_MAP_PARTS.brandDot);
  const items = all<HTMLElement>(sticky, STAR_MAP_PARTS.creator);
  const hint = one<HTMLElement>(sticky, STAR_MAP_PARTS.hint);

  expectCount(skyStars, SKY_STARS.length, '星空小点');
  expectCount(orbits, SETTLED_FRAME.orbits.length, '轨道');
  expectCount(names, SETTLED_FRAME.orbits.length, '轨道名字');
  expectCount(minorLines, SETTLED_FRAME.minorStars.length, '小星的连线');
  expectCount(minorStars, SETTLED_FRAME.minorStars.length, '没写名字的小星');
  expectCount(links, CREATORS.length, '达人的连线');
  expectCount(items, CREATORS.length, '达人');

  // —— 动效里才有的东西 ——
  const svg = brandDot.ownerSVGElement ?? brandDot.parentNode!;
  const circle = (style: Record<string, string>) => {
    const element = document.createElementNS(SVG_NS, 'circle');
    for (const [name, value] of Object.entries(style)) {
      element.style.setProperty(name, value);
    }
    svg.insertBefore(element, brandDot);
    added.push(element);
    return element;
  };

  // 星空分远、近两层，鼠标移动时反方向各移几个像素：小的点在远处，连线和大一点的点在近处
  const skyChildren = [...sky.childNodes];
  const far = document.createElementNS(SVG_NS, 'g');
  const nearLayer = document.createElementNS(SVG_NS, 'g');
  sky.append(far, nearLayer);
  skyStars.forEach((star, index) => {
    if (SKY_STARS[index]![2] <= 0.8) far.append(star);
  });
  nearLayer.append(...skyLines);
  skyStars.forEach((star, index) => {
    if (SKY_STARS[index]![2] > 0.8) nearLayer.append(star);
  });
  undo.push(() => {
    sky.replaceChildren(...skyChildren);
  });

  // 约一半的星空小点在闪（CSS 动画，只有一直在动的那部分在跑时才走）
  for (const [index, period, delay] of SKY_TWINKLE) {
    const star = skyStars[index]!;
    writer.attr(
      star,
      'class',
      `${star.getAttribute('class') ?? ''} ${TWINKLE_CLASS}`.trim(),
    );
    writer.style(star, '--twinkle-period', `${period}s`);
    writer.style(star, '--twinkle-delay', `${delay}s`);
  }

  const creators: CreatorParts[] = items.map((item, index) => {
    const label = one<HTMLElement>(item, STAR_MAP_PARTS.label);
    const original = one<HTMLElement>(item, STAR_MAP_PARTS.status);
    const status = original.cloneNode(true) as HTMLElement;
    status.removeAttribute('data-status');
    status.setAttribute(ANIMATED_STATUS_ATTRIBUTE, '');
    status.setAttribute('aria-hidden', 'true');
    original.after(status);
    added.push(status);
    writer.attr(
      original,
      'class',
      `${original.getAttribute('class') ?? ''} ${VISUALLY_HIDDEN_CLASS}`.trim(),
    );

    const statusTag = one<HTMLElement>(status, '.status-tag');
    // 状态文字换成一个文字节点，换状态时只改它
    for (const node of [...statusTag.childNodes]) {
      if (node.nodeType === node.TEXT_NODE) node.remove();
    }
    const statusText = document.createTextNode('');
    statusTag.append(statusText);

    // 账号名那一块按挨着头像的那一边缩放
    writer.style(
      label,
      'transform-origin',
      CREATORS[index]!.text.right === undefined ? '0 50%' : '100% 50%',
    );

    return {
      link: links[index]!,
      avatar: one<HTMLElement>(item, STAR_MAP_PARTS.avatar),
      label,
      status,
      statusTag,
      statusText,
      halo: circle({
        fill: 'none',
        stroke: 'var(--paper)',
        'stroke-width': '1.2',
      }),
    };
  });

  // 作品沿线回到品牌的小点，在头像外的小圈上面、品牌圆点下面
  const delivery = circle({ fill: 'var(--paper)' });
  delivery.setAttribute('r', '3.2');

  // —— 写一帧 ——
  const shownStatus: (CreatorStatus | null)[] = creators.map(() => null);

  /** 相对落定后那一帧的移动和缩放；没动就是空字符串，元素回到原样 */
  const shift = (dx: number, dy: number, scale: number): string =>
    near(dx, 0, 0.01) && near(dy, 0, 0.01) && near(scale, 1, 0.0005)
      ? ''
      : `translate(${fmt(dx)}px, ${fmt(dy)}px) scale(${fmt(scale, 4)})`;

  const opacity = (value: number): string =>
    value >= 1 ? '' : fmt(Math.max(0, value), 3);

  function render(frame: StarMapFrame) {
    const { plane, sky: skyFrame } = frame;

    // 星空：推近、变亮；两层各自移
    writer.attr(
      sky,
      'transform',
      near(skyFrame.scale, 1, 0.0001)
        ? null
        : `translate(720 574) scale(${fmt(skyFrame.scale, 4)}) translate(-720 -574)`,
    );
    writer.attr(
      sky,
      'opacity',
      skyFrame.opacity >= 1 ? null : fmt(skyFrame.opacity, 3),
    );
    writer.attr(
      far,
      'transform',
      `translate(${fmt(skyFrame.far[0])} ${fmt(skyFrame.far[1])})`,
    );
    writer.attr(
      nearLayer,
      'transform',
      `translate(${fmt(skyFrame.near[0])} ${fmt(skyFrame.near[1])})`,
    );

    // 四圈轨道从外到里画出来；画完的去掉虚线，和静态帧一样
    frame.orbits.forEach((orbit, index) => {
      const element = orbits[index]!;
      writer.attr(element, 'ry', fmt(orbit.ry, 2));
      writer.attr(
        element,
        'transform',
        `rotate(${fmt(plane.tilt, 3)} 720 574)`,
      );
      const whole = orbit.drawn >= 1;
      writer.attr(element, 'pathLength', whole ? null : '1');
      writer.attr(element, 'stroke-dasharray', whole ? null : '1');
      writer.attr(
        element,
        'stroke-dashoffset',
        whole ? null : fmt(1 - orbit.drawn, 4),
      );

      const name = frame.names[index]!;
      const settled = SETTLED_FRAME.names[index]!;
      writer.style(names[index]!, 'opacity', opacity(name.opacity));
      writer.style(
        names[index]!,
        'transform',
        shift(name.right - settled.right, name.top - settled.top, 1),
      );
    });

    // 没写名字的小星：沿轨道转，连线跟着。还没出现的也照样写位置：
    // 页面上的样子只由进度和时间决定，往回滚能原样倒回去
    frame.minorStars.forEach((star, index) => {
      const dot = minorStars[index]!;
      const line = minorLines[index]!;
      writer.attr(dot, 'opacity', star.hidden ? '0' : null);
      writer.attr(line, 'opacity', star.hidden ? '0' : null);
      writer.attr(dot, 'cx', fmt(star.x, 1));
      writer.attr(dot, 'cy', fmt(star.y, 1));
      writer.attr(dot, 'r', fmt(star.r, 1));
      writer.attr(
        dot,
        MINOR_STARS[index]!.hollow ? 'stroke-opacity' : 'fill-opacity',
        fmt(star.alpha),
      );
      writer.attr(
        line,
        'd',
        `M 720 574 L ${fmt(star.lineEnd[0], 1)} ${fmt(star.lineEnd[1], 1)}`,
      );
      writer.attr(line, 'stroke-opacity', fmt(star.lineAlpha));
    });

    // 四位达人
    frame.creators.forEach((creator, index) => {
      const parts = creators[index]!;
      const settled = SETTLED_FRAME.creators[index]!;
      writer.attr(parts.link, 'opacity', creator.hidden ? '0' : null);
      writer.style(parts.avatar, 'opacity', creator.hidden ? '0' : '');
      writer.style(
        parts.label,
        'opacity',
        creator.hidden ? '0' : opacity(creator.labelOpacity),
      );
      writer.attr(parts.halo, 'opacity', fmt(creator.halo.opacity, 3));
      writer.style(
        parts.avatar,
        'transform',
        shift(
          creator.x - settled.x,
          creator.y - settled.y,
          (creator.diameter * creator.pop) / settled.diameter,
        ),
      );
      writer.style(
        parts.label,
        'transform',
        shift(
          creator.labelAnchor[0] - settled.labelAnchor[0],
          creator.labelAnchor[1] - settled.labelAnchor[1],
          creator.handleSize / settled.handleSize,
        ),
      );

      // 连线：线型跟着状态走（已确认实线、待确认虚线、未知点线）
      const line = linkLook(creator.status);
      writer.attr(
        parts.link,
        'd',
        `M 720 574 L ${fmt(creator.linkEnd[0], 1)} ${fmt(creator.linkEnd[1], 1)}`,
      );
      writer.attr(parts.link, 'stroke-opacity', line.alpha);
      writer.attr(parts.link, 'stroke-dasharray', line.dash);
      writer.attr(parts.link, 'stroke-linecap', line.cap);

      if (shownStatus[index] !== creator.status) {
        const previous = shownStatus[index];
        if (previous) parts.statusTag.classList.remove(previous);
        else parts.statusTag.classList.remove('ok', 'wait', 'unknown');
        parts.statusTag.classList.add(creator.status);
        parts.statusText.data = STATUS_LABELS[creator.status];
        shownStatus[index] = creator.status;
      }

      writer.attr(parts.halo, 'cx', fmt(creator.x, 1));
      writer.attr(parts.halo, 'cy', fmt(creator.y, 1));
      writer.attr(parts.halo, 'r', fmt(creator.halo.r, 1));
    });

    // 作品回来：小点沿线走，品牌圆点鼓一下
    const back = frame.delivery ?? { x: 720, y: 574, opacity: 0 };
    writer.attr(delivery, 'opacity', fmt(back.opacity, 3));
    writer.attr(delivery, 'cx', fmt(back.x, 1));
    writer.attr(delivery, 'cy', fmt(back.y, 1));
    writer.attr(brandDot, 'r', fmt(frame.brandRadius));

    writer.style(hint, 'opacity', opacity(frame.hint));
  }

  // —— 进度、时间、鼠标 ——
  let progress = 0;
  let time = 0;
  const pointer: Pointer = { ...POINTER_AT_REST };
  const target: Pointer = { ...POINTER_AT_REST };

  const draw = () =>
    render(
      starMapFrame({
        progress,
        time,
        pointer,
        ambient: easeOut(clamp01(time / AMBIENT_FADE_IN)),
      }),
    );

  let running = false;
  let handle = 0;
  let last: number | null = null;
  const tick = (now: number) => {
    const step = last === null ? 0 : Math.min(MAX_STEP, (now - last) / 1000);
    last = now;
    time += step;
    const follow = 1 - Math.pow(1 - POINTER_EASE, step * 60);
    pointer.x += (target.x - pointer.x) * follow;
    pointer.y += (target.y - pointer.y) * follow;
    draw();
    handle = environment.requestFrame(tick);
  };

  let inView = false;
  let pageVisible = environment.pageVisible();
  const update = () => {
    const live = inView && pageVisible;
    if (live === running) return;
    running = live;
    if (live) {
      last = null;
      handle = environment.requestFrame(tick);
      sticky.setAttribute(STAR_MAP_LIVE_ATTRIBUTE, '');
    } else {
      environment.cancelFrame(handle);
      sticky.removeAttribute(STAR_MAP_LIVE_ATTRIBUTE);
    }
  };
  undo.push(
    environment.watchViewport(sticky, (visible) => {
      inView = visible;
      update();
    }),
    environment.watchPage((visible) => {
      pageVisible = visible;
      update();
    }),
  );

  // 鼠标移动时轨道面跟着偏；触屏上没有这一条
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const { width, height } = environment.viewportSize();
    target.x = clamp01(event.clientX / width) * 2 - 1;
    target.y = clamp01(event.clientY / height) * 2 - 1;
  };
  const onPointerLeave = () => {
    target.x = 0;
    target.y = 0;
  };
  sticky.addEventListener('pointermove', onPointerMove);
  sticky.addEventListener('pointerleave', onPointerLeave);
  undo.push(() => {
    sticky.removeEventListener('pointermove', onPointerMove);
    sticky.removeEventListener('pointerleave', onPointerLeave);
  });

  draw();

  return {
    setProgress(value) {
      progress = clamp01(value);
      draw();
    },
    destroy() {
      running = false;
      environment.cancelFrame(handle);
      sticky.removeAttribute(STAR_MAP_LIVE_ATTRIBUTE);
      for (const step of undo.reverse()) step();
      for (const element of added) element.remove();
      writer.restore();
    },
  };
}

/** 连线的线型写成属性值，和静态帧一样（star-map.ts 的 LINK_STYLES） */
const linkLook = (status: CreatorStatus) => {
  const style = LINK_STYLES[status];
  return {
    alpha: String(style.alpha),
    dash: style.dash ?? null,
    cap: style.round ? 'round' : null,
  };
};
