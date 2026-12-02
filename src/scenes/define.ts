// 场景模块的写法。每屏一个文件，命名 <场景名>.scene.ts，默认导出 defineScene(...)
// （时间线绑滚动进度）或 defineClockScene(...)（按时间自己播，W-01 加）。
// 这里只引 GSAP 的类型：GSAP 本身由运行时按需加载，静态帧下不下载（见 start.ts）。
import type { gsap } from 'gsap';
import type { SceneClock } from './clock';
import type { SceneLayout } from './mode';

export type Gsap = typeof gsap;
export type SceneTimeline = gsap.core.Timeline;

export interface SceneContext {
  /** 这一屏固定在屏幕上的那一层（position: sticky）。要动的元素都从它往下找 */
  sticky: HTMLElement;
  /**
   * 按哪一套排：phone 是窗口 767 以下（design/screens-mobile/，按 motion.md「手机版」动），
   * desktop 是 1440 的画布。窗口跨过 767/768 时运行时会拆掉重建，场景模块不用自己听
   */
  layout: SceneLayout;
  gsap: Gsap;
  /**
   * 这一屏的时间线，已经绑到滚动进度上，总长是 1：
   * 位置和时长直接写进度，照 design/motion.md 的表格抄。
   * 比如「0.15 → 0.45」写成 timeline.to(目标, { ..., duration: 0.3 }, 0.15)。
   * 默认匀速（ease: 'none'），要缓动的自己在那一段上写。
   */
  timeline: SceneTimeline;
  /**
   * 进度每变一次就调用一次，登记时先按当前进度调用一次。
   * 时间线不好表达的事放这里：按公式摆位置、换数字、换文字。
   */
  onProgress(render: (progress: number) => void): void;
  /**
   * 要一个这一屏自己的钟（src/scenes/clock.ts），给绑滚动进度、又有一部分要按时间一直动下去的屏用
   * （#68：第 4 屏两侧的列一直慢慢往上刷）。和按时间自己播的屏是同一种钟：固定层六成进了视口才开始走，
   * 不在视口里、页面不可见、按了暂停时停住。退回静态帧时由运行时停掉。
   * 会一直动下去的东西要能暂停（docs/scenes.md「按时间自己播的一屏」）。
   */
  createClock(): SceneClock;
}

/**
 * 往时间线上加这一屏的动效。GSAP 改过的样式，退回静态帧时会自动还原；
 * 自己动手改的（文字、类名、不经 GSAP 写的样式）要返回一个函数把它们改回去。
 */
export type SceneBuild = (context: SceneContext) => void | (() => void);

export function defineScene(build: SceneBuild): SceneBuild {
  return build;
}

export interface ClockSceneContext {
  /** 这一屏固定在屏幕上的那一层（position: sticky）。要动的元素都从它往下找 */
  sticky: HTMLElement;
  /** 按哪一套排，同 SceneContext.layout */
  layout: SceneLayout;
  /**
   * 这一屏自己的钟（src/scenes/clock.ts）：固定层六成进了视口才开始走，
   * 不在视口里、页面不可见、按了暂停时停住。画面按 clock.onFrame 给的时间画
   */
  clock: SceneClock;
}

/**
 * 按时间自己播的一屏：不绑滚动进度，不用 GSAP。
 * 自己动手改的东西要返回一个函数改回去（钟由运行时停掉）。
 */
export type ClockSceneBuild = (
  context: ClockSceneContext,
) => void | (() => void);

export interface ClockScene {
  kind: 'clock';
  build: ClockSceneBuild;
}

/** 用它的屏，Scene 要加 clock（<Scene name="…" length={…} clock>）：运行时不用先加载模块就知道要不要 GSAP */
export function defineClockScene(build: ClockSceneBuild): ClockScene {
  return { kind: 'clock', build };
}

/** 场景模块的默认导出：两种之一 */
export type SceneDefinition = SceneBuild | ClockScene;

export function isClockScene(
  definition: SceneDefinition,
): definition is ClockScene {
  return typeof definition === 'object' && definition.kind === 'clock';
}
