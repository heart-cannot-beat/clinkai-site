// 产品页第 2、3 屏的场景模块（#56）共用的几样：只写变了的样式、找不到东西就报错、
// 图片什么时候到、键盘聚焦时才显示的按钮。都是往页面上写的，数和公式不在这里。
import { phoneCorners } from '../phone/corners';
import type { SceneClock } from '../scenes/clock';
import type { SceneLayout } from '../scenes/mode';
import { mountPauseKey } from '../scenes/pause';
import { PRODUCTS_PAUSE_LABEL, PRODUCTS_RESUME_LABEL } from '../data/products';

/** 页面上找不到就报错：场景写错了，运行时整页退回静态帧 */
export function need<T>(element: T | null | undefined, what: string): T {
  if (!element) throw new Error(`产品页的画面不全：找不到${what}`);
  return element;
}

/** 只在值变了的时候写样式；退回静态帧时把 style 整个放回原样 */
export class StyleWriter {
  private readonly written = new Map<string, string>();
  private readonly still: string | null;

  constructor(readonly element: HTMLElement) {
    this.still = element.getAttribute('style');
  }

  set(property: string, value: string): void {
    if (this.written.get(property) === value) return;
    this.written.set(property, value);
    this.element.style.setProperty(property, value);
  }

  restore(): void {
    restoreAttribute(this.element, 'style', this.still);
    this.written.clear();
  }
}

export function restoreAttribute(
  element: Element,
  name: string,
  value: string | null,
): void {
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

/** 一张图下载、解码完（或者加载失败，不再等它）就调用 done */
export function whenImageReady(
  image: HTMLImageElement,
  done: () => void,
): void {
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

export interface ControlButton {
  label: string;
  onPress(): void;
}

/**
 * 这一屏的按钮：
 * - 暂停键一直看得见，在左下角圆点右边（src/scenes/pause.ts，#70；design/motion.md「两屏共用：要能停下来」）。
 *   按下调 clock.pause()，再按 clock.resume()，名称跟着换；每次按下以后调 onPause。
 * - 别的按钮（第 2 屏的「上一个产品」「下一个产品」）放在按钮位（ScreenControls.astro）里，
 *   平时看不见，键盘聚焦到哪个哪个才显示。
 * - 手机上（P-02）圆点整页一个、固定在左下角：暂停键放在它旁边，这一屏在圆点底下时才露出来（src/phone/corners.ts）。
 * 返回的函数把按钮都拿掉。
 */
export function mountScreenControls(
  sticky: HTMLElement,
  clock: SceneClock,
  buttons: ControlButton[] = [],
  onPause: () => void = () => {},
  layout: SceneLayout = 'desktop',
): () => void {
  const slot = need(
    sticky.querySelector<HTMLElement>('[data-screen-controls]'),
    '放按钮的位置',
  );
  const document = slot.ownerDocument;
  const labels = { pause: PRODUCTS_PAUSE_LABEL, resume: PRODUCTS_RESUME_LABEL };
  const corners = layout === 'phone' ? phoneCorners(document) : null;
  // 先找齐要用的东西再往页面上放按钮：找不到就报错，不留下半截
  const screen = corners
    ? need(sticky.querySelector('[data-screen]'), '这一屏')
    : null;
  const dot = corners
    ? null
    : need(sticky.querySelector<HTMLElement>('[data-sound-dot]'), '左下角圆点');
  const made = buttons.map(({ label, onPress }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', onPress);
    slot.append(button);
    return button;
  });
  const unmountPause =
    corners && screen
      ? corners.addPauseKey(screen, clock, labels, onPause)
      : mountPauseKey(dot!, clock, labels, { onChange: onPause });
  return () => {
    for (const button of made) button.remove();
    unmountPause();
  };
}
