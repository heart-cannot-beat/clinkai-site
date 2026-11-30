// 首屏的画面怎么跟着进度和时间变（M-02）。
// 挂上去时补上只有动效模式才有的东西：声音开关、可以点的图例、会换的第三行大字、右下角的计数；
// 拆下来时一样不剩地还原成静态帧，HTML 和挂上去之前一字不差。
// 静态帧（HeroScreen.astro）因此和设计稿一样：没有这几样东西，手机和「减少动态效果」下也就没有。
// 公式在 hero-motion.ts；什么时候画下一帧、滚动和鼠标怎么接进来在 01-hero.scene.ts。
import { SOUND_TOGGLE_LABEL } from '../data/site';
import { mountSoundToggle, type Sound } from '../scenes/sound';
import {
  approach,
  backOut,
  COLLAPSE_START,
  counterText,
  introAt,
  LAYER_PITCHES,
  layerAt,
  legendProgress,
  MOTION,
  plateCorner,
  platePose,
  plateTransform,
  type Point,
  STILL,
  STILL_POSE,
  stackTarget,
  stackTransform,
  type StackPose,
} from './hero-motion';

export interface HeroStageOptions {
  sound: Sound;
  /** 挂上去的时刻（毫秒，和 requestAnimationFrame 给的时间是同一个钟）：进场从这时开始 */
  now: number;
  /** 点图例的某一行时，滚到这一屏的这个进度 */
  scrollTo(progress: number): void;
}

export interface HeroStage {
  /** 现在的滚动进度 */
  readonly progress: number;
  /** 滚动进度变了：换层、换字、换计数，开着声音时响一声 */
  setProgress(progress: number): void;
  /** 鼠标在窗口里的位置，-1 到 1 */
  setPointer(x: number, y: number): void;
  /** 画一帧。now 是毫秒 */
  frame(now: number): void;
  /** 进场从头再播一遍 */
  replayIntro(now: number): void;
  /** 量图例细线的位置。字体加载完、文字宽度变了要再量一次 */
  measure(): void;
  /** 拆下来，还原成静态帧 */
  destroy(): void;
}

/** 图例的一行，和它连着的那块板 */
interface Row {
  layer: number;
  item: HTMLElement;
  button: HTMLButtonElement;
  line: HTMLElement;
  dot: HTMLElement;
  /** 细线在画布上的起点、静态帧里的终点（像素），和终点相对板左角的偏移。没量出来（宽是 0）时不动它 */
  start?: Point;
  end?: Point;
  offset?: Point;
  width?: number;
}

function need<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`首屏的画面里没有 ${selector}`);
  return found;
}

/** 从这个元素一路加到画布（整摞所在的那一层）的左上角 */
function offsetWithin(element: HTMLElement, canvas: Element | null): Point {
  let x = 0;
  let y = 0;
  let at = element as HTMLElement | null;
  while (at && at !== canvas) {
    x += at.offsetLeft;
    y += at.offsetTop;
    at = at.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

export function mountHero(
  sticky: HTMLElement,
  options: HeroStageOptions,
): HeroStage {
  const document = sticky.ownerDocument;
  const stack = need<HTMLElement>(sticky, '[data-hero-stack]');
  const slabs = [...sticky.querySelectorAll<HTMLElement>('[data-hero-slab]')];
  const legend = need<HTMLElement>(sticky, '[data-hero-legend]');
  const title = need<HTMLElement>(sticky, '[data-hero-title-word]');
  const hint = need<HTMLElement>(sticky, '[data-scroll-hint]');
  const soundDot = need<HTMLElement>(sticky, '[data-sound-dot]');
  const items = [...legend.querySelectorAll<HTMLElement>('[data-hero-row]')];
  if (slabs.length !== 6 || items.length !== 6) {
    throw new Error(
      `首屏应该有 6 块板、6 行图例，现在是 ${slabs.length} 块、${items.length} 行`,
    );
  }

  // 自己写的行内样式，拆下来时原样放回去
  const savedStyles = new Map<HTMLElement, string | null>();
  const styleOf = (element: HTMLElement) => {
    if (!savedStyles.has(element)) {
      savedStyles.set(element, element.getAttribute('style'));
    }
    return element.style;
  };

  // ---------- 声音开关 ----------
  const unmountToggle = mountSoundToggle(
    soundDot,
    options.sound,
    SOUND_TOGGLE_LABEL,
  );

  // ---------- 图例：每一行的编号和名字包进按钮，点了滚到那一层 ----------
  const words: string[] = [];
  const rows: Row[] = items.map((item) => {
    const layer = Number(item.dataset.heroRow);
    words[layer] = item.dataset.heroWord ?? '';
    const line = need<HTMLElement>(item, '[data-hero-line]');
    const dot = need<HTMLElement>(item, '[data-hero-dot]');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hero-legend-button';
    while (item.firstChild && item.firstChild !== line) {
      button.append(item.firstChild);
    }
    item.prepend(button);
    button.addEventListener('click', () =>
      options.scrollTo(legendProgress(layer)),
    );
    return { layer, item, button, line, dot };
  });
  const rowOf = (layer: number) => rows.find((row) => row.layer === layer);

  // ---------- 第三行大字：读屏读到的一直是原来的字，看到的是会换的那一份 ----------
  const titleNodes = [...title.childNodes];
  const still = title.textContent ?? '';
  const spoken = document.createElement('span');
  spoken.className = 'hero-word-spoken';
  spoken.textContent = still;
  const roll = document.createElement('span');
  roll.className = 'hero-word-roll';
  roll.setAttribute('aria-hidden', 'true');
  roll.textContent = still;
  title.replaceChildren(spoken, roll);

  const showWord = (text: string, animate: boolean) => {
    if (roll.textContent === text) return;
    roll.textContent = text;
    if (animate && typeof roll.animate === 'function') {
      roll.animate(
        [{ transform: 'translateY(105%)' }, { transform: 'translateY(0)' }],
        { duration: 520, easing: 'cubic-bezier(.2, .8, .2, 1)' },
      );
    }
  };

  // ---------- 右下角的计数，在 SCROLL ↓ 左边 ----------
  const counter = document.createElement('span');
  counter.className = 'hero-count';
  counter.setAttribute('aria-hidden', 'true');
  counter.hidden = true;
  hint.prepend(counter);

  // ---------- 量图例细线 ----------
  const canvas = stack.offsetParent;
  function measure() {
    for (const row of rows) {
      const width = row.line.offsetWidth;
      if (!width) continue;
      const origin = offsetWithin(row.line, canvas);
      const start = { x: origin.x, y: origin.y + row.line.offsetHeight / 2 };
      const end = { x: start.x + width, y: start.y };
      const corner = plateCorner(
        STILL_POSE,
        platePose(row.layer, STILL.gap, 0, 1),
      );
      row.start = start;
      row.end = end;
      row.width = width;
      row.offset = { x: end.x - corner.x, y: end.y - corner.y };
    }
  }
  measure();

  // ---------- 状态 ----------
  let progress = 0;
  let layer = -1;
  let shownOnce = false;
  let pointer: Point = { x: 0, y: 0 };
  const mountedAt = options.now;
  let introStart = options.now;
  const landed = slabs.map(() => false);
  let lastFrame: number | undefined;
  let pose: StackPose | undefined;
  const pulls = slabs.map(() => 0);

  function setProgress(next: number) {
    progress = next;
    const nextLayer = layerAt(next);
    if (shownOnce && nextLayer === layer) return;
    const changed = shownOnce;
    shownOnce = true;
    layer = nextLayer;

    legend.dataset.lines = layer >= 0 ? 'on' : 'off';
    for (const row of rows) {
      if (layer < 0) delete row.item.dataset.state;
      else row.item.dataset.state = row.layer === layer ? 'on' : 'off';
      if (row.layer === layer) row.button.setAttribute('aria-current', 'step');
      else row.button.removeAttribute('aria-current');
    }
    showWord(layer >= 0 ? words[layer]! : still, changed);
    counter.hidden = layer < 0;
    counter.textContent = layer >= 0 ? counterText(layer) : '';

    if (!changed) return;
    if (layer >= 0) {
      options.sound.clink(LAYER_PITCHES[layer], 0.32);
    } else if (next >= COLLAPSE_START) {
      // 合成一块：六声连着响
      LAYER_PITCHES.forEach((pitch, index) =>
        options.sound.clink(pitch, 0.22, index * 0.045),
      );
    }
  }

  function frame(now: number) {
    const elapsed =
      lastFrame === undefined ? 0 : Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    const target = stackTarget(progress, pointer, (now - mountedAt) / 1000);
    const first = pose === undefined;
    const current: StackPose = first
      ? { ...target }
      : {
          rotateX: approach(
            pose!.rotateX,
            target.rotateX,
            MOTION.follow.stack,
            elapsed,
          ),
          rotateZ: approach(
            pose!.rotateZ,
            target.rotateZ,
            MOTION.follow.stack,
            elapsed,
          ),
          gap: approach(pose!.gap, target.gap, MOTION.follow.stack, elapsed),
          scale: approach(
            pose!.scale,
            target.scale,
            MOTION.follow.stack,
            elapsed,
          ),
          lift: target.lift,
        };
    pose = current;
    styleOf(stack).transform = stackTransform(current);

    const seconds = (now - introStart) / 1000;
    slabs.forEach((slab, index) => {
      const intro = introAt(seconds, index);
      if (!landed[index] && intro >= MOTION.intro.landAt) {
        landed[index] = true;
        options.sound.clink(LAYER_PITCHES[index], 0.42);
      }
      const wanted = index === layer ? 1 : 0;
      pulls[index] = first
        ? wanted
        : approach(pulls[index]!, wanted, MOTION.follow.pull, elapsed);
      const plate = platePose(
        index,
        current.gap,
        pulls[index]!,
        backOut(intro),
      );

      const style = styleOf(slab);
      style.transform = plateTransform(plate);
      style.opacity = intro < 1 ? String(Math.min(1, intro * 3)) : '';
      style.filter = layer >= 0 && index !== layer ? MOTION.dimmed : '';

      // 图例细线：起点跟着图例那一行，终点跟着这块板的左角
      const row = rowOf(index);
      if (!row?.start || !row.end || !row.offset || !row.width) return;
      const corner = plateCorner(current, plate);
      const end = { x: corner.x + row.offset.x, y: corner.y + row.offset.y };
      const dx = end.x - row.start.x;
      const dy = end.y - row.start.y;
      styleOf(row.line).transform =
        `rotate(${Math.atan2(dy, dx)}rad) scaleX(${Math.hypot(dx, dy) / row.width})`;
      styleOf(row.dot).transform =
        `translate(${end.x - row.end.x}px, ${end.y - row.end.y}px)`;
    });
  }

  return {
    get progress() {
      return progress;
    },
    setProgress,
    setPointer(x, y) {
      pointer = { x, y };
    },
    frame,
    replayIntro(now) {
      introStart = now;
      landed.fill(false);
    },
    measure,
    destroy() {
      unmountToggle();
      for (const row of rows) {
        row.button.replaceWith(...row.button.childNodes);
        delete row.item.dataset.state;
      }
      delete legend.dataset.lines;
      title.replaceChildren(...titleNodes);
      counter.remove();
      for (const [element, style] of savedStyles) {
        if (style === null) element.removeAttribute('style');
        else element.setAttribute('style', style);
      }
    },
  };
}
