// 示例视频的播放规则（design/motion.md 04 屏）。ExampleVideo 组件里的脚本按这里判断。
import { SCENE_MODE_ATTRIBUTE } from '../scenes/mode';
export { PHONE_LAYOUT_QUERY as PHONE_QUERY } from '../scenes/mode';

/** 系统开了「减少动态效果」 */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** 视频露出多少才开始播：一半 */
export const PLAY_THRESHOLD = 0.5;

/** 滚动场景的外层。和 src/scenes/runtime.ts 的 SCENE_SELECTOR 是同一个（video.test.ts 比对） */
export const SCENE_SELECTOR = '[data-scene]';

/**
 * 放在滚动场景里的视频，动效模式下什么时候播由场景说了算：场景在该播的时候给 <video> 加上这个属性，
 * 不该播的时候拿掉（04 屏：进度过了 0.75 才从头播，往回滚过 0.75 停下）。
 * 静态帧下没有这一条，照旧进入视口就播。
 */
export const SCENE_CUE_ATTRIBUTE = 'data-scene-cue';

/**
 * 只在场景说播的时候播的视频（ExampleVideo 的 play="on-cue"；12-02 起第 4 屏两侧那两格，#78）：
 * 动效模式下场景给它加了 SCENE_CUE_ATTRIBUTE 才播。静态帧下（手机、微信、减少动态效果）一直是封面图，
 * 不像中间那条进了视口就播。
 */
export const SCENE_ONLY_ATTRIBUTE = 'data-scene-only';

/**
 * 动效模式下，场景里的视频在场景说「播」之前一直等着：显示封面图。
 * GSAP 还没下载完、场景还没建好的那一小会儿也是等着，不会先播起来。
 * 只在场景说播的时候播的视频，静态帧下也一直等着。
 */
export function heldByScene(video: Element, root: Element): boolean {
  const motion = root.getAttribute(SCENE_MODE_ATTRIBUTE) === 'motion';
  const cued = video.hasAttribute(SCENE_CUE_ATTRIBUTE);
  if (video.hasAttribute(SCENE_ONLY_ATTRIBUTE)) return !(motion && cued);
  return motion && video.closest(SCENE_SELECTOR) !== null && !cued;
}

/**
 * 能不能播：开了减少动态效果、场景让它等着，都只显示封面图。
 * 手机上 12-02 起也播（P-02，design/motion.md「04 达人」退路第 2 条）：手机上不显示的那一份
 * 进不了视口，本来就不会播；手机那一份里中间那条由手机的场景说什么时候播
 */
export function canPlay(viewer: {
  reducedMotion: boolean;
  /** 窗口 767 以下。现在不影响播不播，留着给调用的一方照原样传 */
  phone?: boolean;
  /** 场景让它等着（heldByScene） */
  held?: boolean;
}): boolean {
  return !viewer.reducedMotion && !viewer.held;
}

/** 视口里露出的比例够不够播。只看 isIntersecting 不够：露出不到一半时它也是 true */
export function visibleEnough(entry: {
  isIntersecting: boolean;
  intersectionRatio: number;
}): boolean {
  return entry.isIntersecting && entry.intersectionRatio >= PLAY_THRESHOLD;
}

/** ExampleVideo 里的 <video> 用到的那几样，测试里可以换成假的 */
export interface PlayableVideo {
  currentTime: number;
  play(): Promise<void>;
  pause(): void;
  /** 开始播放以后记上 data-playing，视频才不透明（ExampleVideo 的样式） */
  dataset: DOMStringMap;
}

export interface Playback {
  /** 视口里露出的够不够（visibleEnough） */
  setVisible(visible: boolean): void;
  /** 按现在能不能播（canPlay）摆好：该播就从头播，不该播就停 */
  sync(allowed: boolean): void;
  /** <video> 的 playing 事件 */
  onPlaying(): void;
}

/**
 * 一条视频的播放：在视口里、又能播的时候从头播。
 * 只是离开了视口：暂停（反正看不见），回来时从头播。
 * 不能播了（减少动态效果、手机、场景让它等着）：停下，回到封面图。
 * 浏览器不让播（省电模式等）：留在封面图。
 */
export function createPlayback(video: PlayableVideo): Playback {
  let visible = false;
  let running = false;
  // 每次开始播记一个号：上一次 play() 被打断、迟到的失败不能把这一次停掉
  let attempt = 0;

  const start = () => {
    running = true;
    const mine = ++attempt;
    video.currentTime = 0;
    video.play().catch(() => {
      if (!running || mine !== attempt) return;
      running = false;
      video.pause();
      delete video.dataset.playing;
    });
  };

  return {
    setVisible(value) {
      visible = value;
    },
    sync(allowed) {
      if (visible && allowed) {
        if (!running) start();
        return;
      }
      if (running) {
        running = false;
        video.pause();
      }
      if (!allowed) delete video.dataset.playing;
    },
    onPlaying() {
      if (running) video.dataset.playing = '';
    },
  };
}
