// 首屏的画面怎么跟着进度和时间变（M-02）。
// 挂上去时补上只有动效模式才有的东西：声音开关、可以点的图例、会换的第三行大字、右下角的计数；
// 还有 #62 补的：板上一直在动的内容、黑点、图例说明（从 <template data-hero-live> 放进页面）。
// 拆下来时一样不剩地还原成静态帧，HTML 和挂上去之前一字不差。
// 静态帧（HeroScreen.astro）因此和设计稿一样：没有这几样东西，手机和「减少动态效果」下也就没有。
// 公式在 hero-motion.ts，板上的内容在 hero-live.ts；什么时候画下一帧、滚动和鼠标怎么接进来在 01-hero.scene.ts。
// F-02（#114）：板跟着滚动连续抽出、推回（pullAt），整摞随滚动慢慢转（stackTurn）；
// 图例、大字、计数、声音、其余几块变灰、黑点停在哪一层照旧按 layerAt 在分界线上换。
//
// 手机上（P-02，design/motion.md「手机版 · 01 首屏」）全部照桌面，只换几处：声音开关、暂停键放在整页一个的圆点旁边；
// 抽出来的板不超出屏幕左右两边（超出就按比例缩小抽出的距离，hero-motion.ts 的 phoneReach）；
// 这一层的那句说明临时顶替「做你的海外市场部」那一行（淡出淡入各 200ms），合成一块以后换回来；
// 计数出现在 SCROLL ↓ 的位置（样式在 HeroScreen.astro）。
import {
  HERO_LAYER_NOTES,
  HERO_PAUSE_LABEL,
  HERO_RESUME_LABEL,
} from '../data/hero';
import { SOUND_TOGGLE_LABEL } from '../data/site';
import { phoneCorners } from '../phone/corners';
import type { SceneLayout } from '../scenes/mode';
import { mountPauseKey } from '../scenes/pause';
import { mountSoundToggle, type Sound } from '../scenes/sound';
import { mountLivePlates } from './hero-live';
import {
  appearAt,
  approach,
  COLLAPSE_START,
  counterText,
  type DotPose,
  dotTarget,
  dotTransform,
  LAYER_COUNT,
  LAYER_PITCHES,
  layerAt,
  legendProgress,
  MOTION,
  phoneReach,
  platePose,
  plateTransform,
  type Point,
  pullAt,
  stackTarget,
  stackTransform,
  stackTurn,
  type StackPose,
} from './hero-motion';

export interface HeroStageOptions {
  sound: Sound;
  /** 挂上去的时刻（毫秒，和 requestAnimationFrame 给的时间是同一个钟）：整摞从这时开始淡入 */
  now: number;
  /** 点图例的某一行时，滚到这一屏的这个进度 */
  scrollTo(progress: number): void;
  /** 按哪一套排（P-02）：手机上有几处不一样，见文件开头。不给就是桌面 */
  layout?: SceneLayout;
  /** 手机上屏幕多宽（抽出来的板不能超出左右两边） */
  screenWidth?(): number;
  /** 手机上那一摞现在缩到几倍（矮屏上随屏高变，hero-motion.ts 的 phoneStackScale）。不给就是 0.6 */
  phoneStackScale?(): number;
  /** 等 ms 毫秒（手机上那句说明淡出以后再换字）。测试里换成假的 */
  wait?(ms: number, done: () => void): void;
}

/** 手机上那句说明淡出、淡入各多久（design/motion.md「手机版 · 01 首屏」） */
export const PHONE_NOTE_FADE = 200;

export interface HeroStage {
  /** 现在的滚动进度 */
  readonly progress: number;
  /** 滚动进度变了：换层、换字、换计数，开着声音时响一声 */
  setProgress(progress: number): void;
  /** 鼠标在窗口里的位置，-1 到 1 */
  setPointer(x: number, y: number): void;
  /** 画一帧。now 是毫秒 */
  frame(now: number): void;
  /** 这一屏露在视口里时为 true：板上的 CSS 动画跟着走或停 */
  setPlaying(playing: boolean): void;
  /** 拆下来，还原成静态帧 */
  destroy(): void;
}

/** 图例的一行 */
interface Row {
  layer: number;
  item: HTMLElement;
  button: HTMLButtonElement;
}

function need<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`首屏的画面里没有 ${selector}`);
  return found;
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
  const phone = options.layout === 'phone';
  const corners = phone ? phoneCorners(document) : null;
  if (phone && !corners) throw new Error('首屏手机上找不到整页一个的圆点');
  const screen = need<HTMLElement>(sticky, '[data-screen]');
  const intro = need<HTMLElement>(sticky, '[data-hero-intro]');
  const template = need<HTMLTemplateElement>(
    sticky,
    'template[data-hero-live]',
  );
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
  const unmountToggle = corners
    ? corners.addSoundToggle(options.sound, SOUND_TOGGLE_LABEL)
    : mountSoundToggle(soundDot, options.sound, SOUND_TOGGLE_LABEL);

  // ---------- 暂停键（#70）：板上一直在动的内容、整摞的摆动和浮动停住；滚动、鼠标视差照常 ----------
  /** 这一屏露在视口里（场景说的） */
  let playing = false;
  let paused = false;
  /** 板上的 CSS 动画：露在视口里、又没按暂停时才走 */
  const showPlaying = () => {
    if (playing && !paused) stack.dataset.heroPlaying = '';
    else delete stack.dataset.heroPlaying;
  };
  const pausable = {
    get paused() {
      return paused;
    },
    pause() {
      paused = true;
      showPlaying();
    },
    resume() {
      paused = false;
      showPlaying();
    },
  };
  const pauseLabels = { pause: HERO_PAUSE_LABEL, resume: HERO_RESUME_LABEL };
  const unmountPause = corners
    ? corners.addPauseKey(screen, pausable, pauseLabels)
    : mountPauseKey(soundDot, pausable, pauseLabels);

  // ---------- 图例：每一行的编号和名字包进按钮，点了滚到那一层 ----------
  const words: string[] = [];
  const rows: Row[] = items.map((item) => {
    const layer = Number(item.dataset.heroRow);
    words[layer] = item.dataset.heroWord ?? '';
    const label = need<HTMLElement>(item, '[data-hero-row-label]');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hero-legend-button';
    label.replaceWith(button);
    button.append(label);
    button.addEventListener('click', () =>
      options.scrollTo(legendProgress(layer)),
    );
    return { layer, item, button };
  });
  const rowOf = (layer: number) => rows.find((row) => row.layer === layer);

  // ---------- 动效版才有的东西（#62）：从模板里拿出来，放到板上、整摞上、图例那一行里 ----------
  const fragment = document.importNode(template.content, true);
  const added = [...fragment.querySelectorAll<HTMLElement>('[data-hero-live]')];
  for (const element of added) {
    const [kind, index] = (element.dataset.heroLive ?? '').split('-');
    const place =
      kind === 'slab'
        ? slabs[Number(index)]
        : kind === 'row'
          ? rowOf(Number(index))?.item
          : kind === 'stack'
            ? stack
            : undefined;
    if (!place) {
      throw new Error(`首屏模板里的 ${element.dataset.heroLive} 没有地方放`);
    }
    place.append(element);
  }
  const ball = need<HTMLElement>(stack, '[data-hero-ball]');
  stack.dataset.heroAlive = '';
  const live = mountLivePlates(slabs, styleOf);

  // ---------- 进场淡入用的一层（#66） ----------
  // 透明度不能加在每块板上：半透明的板叠在一起，会透出底下几块；也不能加在整摞上：整摞是 preserve-3d，
  // 透明度会把它压平。所以挂上去时在整摞外面临时套一层（样式在 HeroScreen.astro），淡入的是这一层
  const fade = document.createElement('div');
  fade.dataset.heroFade = '';
  stack.replaceWith(fade);
  fade.append(stack);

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

  // ---------- 手机：这一层的那句说明顶替「做你的海外市场部」那一行 ----------
  const introText = intro.textContent ?? '';
  const wait =
    options.wait ??
    ((ms: number, done: () => void) => {
      document.defaultView?.setTimeout(done, ms);
    });
  let noteTurn = 0;
  const showNote = (text: string) => {
    if (!phone) return;
    const mine = ++noteTurn;
    const style = styleOf(intro);
    style.transition = `opacity ${PHONE_NOTE_FADE}ms ease`;
    style.opacity = '0';
    wait(PHONE_NOTE_FADE, () => {
      if (mine !== noteTurn) return;
      intro.textContent = text;
      style.opacity = '1';
    });
  };

  // ---------- 状态 ----------
  let progress = 0;
  let layer = -1;
  let shownOnce = false;
  let pointer: Point = { x: 0, y: 0 };
  const mountedAt = options.now;
  let lastFrame: number | undefined;
  let pose: StackPose | undefined;
  let ballPose: DotPose | undefined;
  const pulls = slabs.map(() => 0);
  /**
   * 一直在动的东西自己的时间（秒）：板上的内容、整摞的摆动和浮动都按它走。
   * 只在画帧时走，这一屏看不见时停住；按了暂停也停住（#70）
   */
  let liveSeconds = 0;

  function setProgress(next: number) {
    progress = next;
    const nextLayer = layerAt(next);
    if (shownOnce && nextLayer === layer) return;
    const changed = shownOnce;
    shownOnce = true;
    layer = nextLayer;

    for (const row of rows) {
      if (layer < 0) delete row.item.dataset.state;
      else row.item.dataset.state = row.layer === layer ? 'on' : 'off';
      if (row.layer === layer) row.button.setAttribute('aria-current', 'step');
      else row.button.removeAttribute('aria-current');
    }
    showWord(layer >= 0 ? words[layer]! : still, changed);
    counter.hidden = layer < 0;
    counter.textContent = layer >= 0 ? counterText(layer) : '';
    // 手机：计数在 SCROLL ↓ 的位置（样式按这个属性把 SCROLL ↓ 藏起来）
    if (phone) hint.toggleAttribute('data-hero-counting', layer >= 0);
    if (changed || layer >= 0) {
      showNote(layer >= 0 ? HERO_LAYER_NOTES[layer]! : introText);
    }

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
      lastFrame === undefined
        ? 0
        : Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (!paused) liveSeconds += elapsed;
    const sinceMount = (now - mountedAt) / 1000;
    const base = stackTarget(progress, pointer, liveSeconds);
    // 整摞随滚动慢慢转（F-02）：加在 stackTarget 的结果上，鼠标视差、摆动照旧叠在里面
    const target: StackPose = {
      ...base,
      rotateZ: base.rotateZ + stackTurn(progress),
    };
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

    // 进场（#66）：不从上方飞下来，整摞连同黑点在原地一起淡入，不响
    const appear = appearAt(sinceMount);
    styleOf(fade).opacity =
      appear < 1 ? String(Math.round(appear * 1000) / 1000) : '';
    const width = phone ? (options.screenWidth?.() ?? 0) : 0;
    const stackScale = options.phoneStackScale?.();
    const reachOf = (index: number) =>
      phone ? phoneReach(index, current, pulls[index]!, width, stackScale) : 1;
    slabs.forEach((slab, index) => {
      // 跟着滚动连续抽出、推回（F-02），再交给跟随
      const wanted = pullAt(progress, index);
      pulls[index] = first
        ? wanted
        : approach(pulls[index]!, wanted, MOTION.follow.pull, elapsed);
      const plate = platePose(
        index,
        current.gap,
        pulls[index]!,
        reachOf(index),
      );

      const style = styleOf(slab);
      style.transform = plateTransform(plate);
      style.filter = layer >= 0 && index !== layer ? MOTION.dimmed : '';
    });

    // 黑点：停在被抽出来的那一层上（没有时是最上面那块）
    const carrier = layer >= 0 ? layer : LAYER_COUNT - 1;
    const wanted = dotTarget(
      carrier,
      current.gap,
      pulls[carrier]!,
      layer >= 0,
      reachOf(carrier),
    );
    // 小样里只有高度和沿板面的挪动是慢慢跟过去的；挪到板角、缩小这两样小样是一下子跳过去，这里也慢慢跟（PR 里列了）
    const follow = (from: number, to: number) =>
      approach(from, to, MOTION.dot.follow, elapsed);
    ballPose =
      ballPose === undefined
        ? wanted
        : {
            x: wanted.x,
            y: follow(ballPose.y, wanted.y),
            z: follow(ballPose.z, wanted.z),
            dx: follow(ballPose.dx, wanted.dx),
            dy: follow(ballPose.dy, wanted.dy),
            scale: follow(ballPose.scale, wanted.scale),
          };
    styleOf(ball).transform = dotTransform(ballPose);

    // 板上一直在动的东西
    live.frame(liveSeconds);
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
    setPlaying(next) {
      playing = next;
      showPlaying();
    },
    destroy() {
      unmountToggle();
      unmountPause();
      live.destroy();
      for (const element of added) element.remove();
      fade.replaceWith(stack);
      delete stack.dataset.heroAlive;
      delete stack.dataset.heroPlaying;
      for (const row of rows) {
        row.button.replaceWith(...row.button.childNodes);
        delete row.item.dataset.state;
      }
      title.replaceChildren(...titleNodes);
      counter.remove();
      hint.removeAttribute('data-hero-counting');
      noteTurn += 1;
      intro.textContent = introText;
      for (const [element, style] of savedStyles) {
        if (style === null) element.removeAttribute('style');
        else element.setAttribute('style', style);
      }
    },
  };
}
