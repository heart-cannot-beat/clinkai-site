// 一直看得见的暂停键（#70）。会一直动下去的屏都要能停：WCAG 2.2.2「暂停、停止、隐藏」（A 级），
// docs/scenes.md「要能停下来」。原来是平时看不见、键盘聚焦才显示的按钮，用鼠标的人不知道能停；
// 12-01 用户把这个决定交给 agent，定成一直看得见（design/README.md 第 14 条）。
//
// - 放在这一屏左下角那个圆点的右边，各屏同一个位置；只有版本墙放进左下角计数块的右上角
//   （圆点右边是计数块的大数字）。样式在 SoundDot.astro 的 is:global 里，和声音开关放在一起：
//   和圆点同色，可点的范围 44×44。
// - 在播时画两道竖线，停住时画一个三角。名称（按钮的无障碍名称，也是鼠标停上去的提示）按下前后各一句，照 design/copy.md。
// - 只在动效模式下有：场景模块放进来，退回静态帧时拿掉。

/** 暂停键管的东西：一般就是这一屏的钟（src/scenes/clock.ts 的 SceneClock） */
export interface Pausable {
  readonly paused: boolean;
  pause(): void;
  resume(): void;
}

export interface PauseLabels {
  /** 在播时的名称：按下就停 */
  pause: string;
  /** 停住时的名称：按下接着播 */
  resume: string;
}

export const PAUSE_KEY_CLASS = 'pause-key';

export interface PauseKeyOptions {
  /** 每次按下以后调用 */
  onChange?(): void;
  /**
   * 圆点右边放不下时，放进这个元素里、贴着它的右上角。现在只有版本墙：
   * 左下角是计数块，圆点右边就是计数块的大数字，所以放进计数块（design/README.md 第 14 条原来提的就是这里）
   */
  inside?: HTMLElement;
  /**
   * 自己决定按钮放在哪（手机上整页一个的角落部件，src/phone/corners.ts，P-02）。
   * 给了它，inside 和「放在圆点后面」都不管
   */
  mount?(button: HTMLButtonElement): void;
}

/**
 * 在 dot（这一屏左下角的圆点，`[data-sound-dot]`）右边放一个暂停键，颜色跟着圆点。
 * 声音开关在的话放在它后面，Tab 顺序也在它后面。
 * 返回拿掉它的函数。
 */
export function mountPauseKey(
  dot: HTMLElement,
  target: Pausable,
  labels: PauseLabels,
  { onChange = () => {}, inside, mount }: PauseKeyOptions = {},
): () => void {
  const document = dot.ownerDocument;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = PAUSE_KEY_CLASS;
  button.dataset.tone = dot.dataset.soundDot === 'paper' ? 'paper' : 'ink';
  const mark = document.createElement('span');
  mark.className = 'pause-key-mark';
  mark.setAttribute('aria-hidden', 'true');
  button.append(mark);

  const show = () => {
    const label = target.paused ? labels.resume : labels.pause;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.state = target.paused ? 'paused' : 'playing';
  };
  show();
  button.addEventListener('click', () => {
    if (target.paused) target.resume();
    else target.pause();
    show();
    onChange();
  });

  if (mount) {
    mount(button);
  } else if (inside) {
    button.dataset.place = 'inside';
    inside.append(button);
  } else {
    const next = dot.nextElementSibling;
    const anchor = next?.classList.contains('sound-toggle') ? next : dot;
    anchor.after(button);
  }
  return () => button.remove();
}
