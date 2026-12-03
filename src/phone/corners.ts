// 手机上固定在屏幕角落的部件（P-02，design/motion.md「手机版 · 共用」、design/README.md「手机上的通用规则」第 3 条）：
// 左下角圆点、右下角菜单按钮，整页一个（PhoneCorners.astro），不像桌面那样每屏一个。
// - 深色屏上圆点换成纸色，菜单按钮不变：看圆点底下是哪一屏（Screen.astro 的 data-screen-tone）。
// - 暂停键：正在播的屏露在屏幕上时出现在圆点右边（和桌面同一种，可点范围 44×44）。
//   哪一屏在圆点底下，就露出哪一屏的暂停键；没有在播的屏时不出现。版本墙的暂停键照旧放在计数块里，不放这里。
// - 声音开关：动效开着、这一页有会响的屏时，圆点就是开关（全站一个声音，src/scenes/sound.ts）。
// 场景模块在手机上通过 phoneCorners() 拿到它；桌面上拿到的是 null，照旧放在每屏自己的圆点旁边。
import {
  mountPauseKey,
  type Pausable,
  type PauseLabels,
} from '../scenes/pause';
import { mountSoundToggle, type Sound } from '../scenes/sound';

/** 整页那一个角落部件的外层（PhoneCorners.astro） */
export const PHONE_CORNERS_SELECTOR = '[data-phone-corners]';

/** 每一屏的底色深浅，记在 Screen.astro 的外层上：paper 是深色底上用纸色 */
export const SCREEN_TONE_ATTRIBUTE = 'data-screen-tone';

/** 一屏的外层（Screen.astro）。圆点底下是哪一屏按它们的位置算 */
export const SCREEN_SELECTOR = '[data-screen]';

/** 圆点中心离窗口底边多远：design/screens-mobile/ 里圆点 bottom 37、10px 高 */
export const DOT_CENTER_FROM_BOTTOM = 42;

export type Tone = 'ink' | 'paper';

/** 一屏在窗口里的上下边（getBoundingClientRect 的那两个） */
export interface ScreenBox {
  top: number;
  bottom: number;
  tone: Tone;
}

/**
 * 窗口里高 y 的那一条横线落在哪一屏上，那一屏的深浅。落在两屏之外（页尾、没有 Screen 的页面）是墨色。
 * 几屏叠着时（场景的固定层）取后面那一屏：页面上后排的盖在前排上面。
 */
export function screenAt<T extends { top: number; bottom: number }>(
  screens: T[],
  y: number,
): T | null {
  let found: T | null = null;
  for (const screen of screens) {
    if (screen.top <= y && y < screen.bottom) found = screen;
  }
  return found;
}

export interface PhoneCorners {
  /** 外层 */
  readonly shell: HTMLElement;
  /** 左下角的圆点 */
  readonly dot: HTMLElement;
  /** 按现在滚到的位置重新定圆点的颜色、露出哪一个暂停键 */
  update(): void;
  /**
   * 这一屏的暂停键：这一屏在圆点底下时出现在圆点右边。返回拿掉它的函数。
   * 名称和样子和桌面的一样（src/scenes/pause.ts）
   */
  addPauseKey(
    screen: Element,
    target: Pausable,
    labels: PauseLabels,
    onChange?: () => void,
  ): () => void;
  /** 圆点当声音开关（几屏都要也只放一个）。返回拿掉的函数 */
  addSoundToggle(sound: Sound, label: string): () => void;
}

interface PauseEntry {
  screen: Element;
  button: HTMLButtonElement;
}

const instances = new WeakMap<Element, PhoneCorners>();

function toneOf(element: Element): Tone {
  return element.getAttribute(SCREEN_TONE_ATTRIBUTE) === 'paper'
    ? 'paper'
    : 'ink';
}

/** 给整页那一个角落部件接上圆点的颜色和暂停键；同一个外层只接一次 */
export function connectPhoneCorners(shell: HTMLElement): PhoneCorners {
  const existing = instances.get(shell);
  if (existing) return existing;

  const document = shell.ownerDocument;
  const view = document.defaultView;
  const dot = shell.querySelector<HTMLElement>('[data-phone-dot]');
  if (!dot) throw new Error('手机的角落部件里没有圆点');
  const slot = shell.querySelector<HTMLElement>('[data-phone-keys]') ?? shell;

  const pauses: PauseEntry[] = [];
  let sound: { count: number; unmount: () => void } | null = null;

  const update = () => {
    const height = view?.innerHeight ?? 0;
    const screens = [
      ...document.querySelectorAll<HTMLElement>(SCREEN_SELECTOR),
    ].map((element) => {
      const box = element.getBoundingClientRect();
      return { element, top: box.top, bottom: box.bottom };
    });
    const under = screenAt(screens, height - DOT_CENTER_FROM_BOTTOM);
    shell.dataset.tone = under ? toneOf(under.element) : 'ink';
    // 圆点底下那一屏（或包着它的外层）登记过暂停键才露出来；Node.contains 包括它自己
    for (const entry of pauses) {
      entry.button.hidden = !under || !entry.screen.contains(under.element);
    }
  };

  let queued = false;
  const schedule = () => {
    if (queued || !view) return;
    queued = true;
    view.requestAnimationFrame(() => {
      queued = false;
      update();
    });
  };
  view?.addEventListener('scroll', schedule, { passive: true });
  view?.addEventListener('resize', schedule);

  const corners: PhoneCorners = {
    shell,
    dot,
    update,
    addPauseKey(screen, target, labels, onChange) {
      let button: HTMLButtonElement | null = null;
      const unmount = mountPauseKey(dot, target, labels, {
        onChange,
        mount(created) {
          button = created;
          slot.append(created);
        },
      });
      const entry: PauseEntry = { screen, button: button! };
      pauses.push(entry);
      update();
      return () => {
        unmount();
        pauses.splice(pauses.indexOf(entry), 1);
      };
    },
    addSoundToggle(target, label) {
      if (!sound) {
        sound = { count: 0, unmount: mountSoundToggle(dot, target, label) };
      }
      sound.count += 1;
      let removed = false;
      return () => {
        if (removed || !sound) return;
        removed = true;
        sound.count -= 1;
        if (sound.count === 0) {
          sound.unmount();
          sound = null;
        }
      };
    },
  };
  instances.set(shell, corners);
  update();
  return corners;
}

/**
 * 场景模块在手机上用：这一页那一个角落部件。桌面上（或页面上没有）是 null，
 * 场景照旧把开关和暂停键放在每屏自己的圆点旁边。
 */
export function phoneCorners(document: Document): PhoneCorners | null {
  const shell = document.querySelector<HTMLElement>(PHONE_CORNERS_SELECTOR);
  return shell ? connectPhoneCorners(shell) : null;
}
