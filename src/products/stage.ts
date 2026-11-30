// 产品页第 2、3 屏的场景模块（#56）共用的几样：只写变了的样式、找不到东西就报错、
// 图片什么时候到、键盘聚焦时才显示的按钮。都是往页面上写的，数和公式不在这里。
import type { SceneClock } from '../scenes/clock';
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
 * 往这一屏的按钮位（ScreenControls.astro）里放按钮：平时看不见，键盘聚焦到哪个哪个才显示
 * （design/motion.md「两屏共用：要能停下来」）。最后一个总是暂停按钮：按下调 clock.pause()，
 * 再按 clock.resume()，按钮上的字（也就是它的名称）跟着换。返回的函数把按钮都拿掉。
 */
export function mountScreenControls(
  sticky: HTMLElement,
  clock: SceneClock,
  buttons: ControlButton[] = [],
  onPause: () => void = () => {},
): () => void {
  const slot = need(
    sticky.querySelector<HTMLElement>('[data-screen-controls]'),
    '放按钮的位置',
  );
  const document = slot.ownerDocument;
  const make = (label: string, onPress: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', onPress);
    slot.append(button);
    return button;
  };
  const made = buttons.map(({ label, onPress }) => make(label, onPress));
  const pause = make(PRODUCTS_PAUSE_LABEL, () => {
    if (clock.paused) clock.resume();
    else clock.pause();
    pause.textContent = clock.paused
      ? PRODUCTS_RESUME_LABEL
      : PRODUCTS_PAUSE_LABEL;
    onPause();
  });
  return () => {
    for (const button of [...made, pause]) button.remove();
  };
}
