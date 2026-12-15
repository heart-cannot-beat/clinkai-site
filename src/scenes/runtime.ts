// 场景运行时：定下这一页是动效还是静态帧；动效时才加载 GSAP，给每个场景建一条时间线，
// 绑到这一屏的滚动进度上。固定在屏幕上靠样式里的 position: sticky（Scene.astro），
// ScrollTrigger 在这里只做「滚到哪，时间线就到哪」这一件事，不用它自己的固定功能。
// 按时间自己播的场景（defineClockScene，W-01 加）不建时间线，给它一个自己的钟（clock.ts）；
// 一页上全是这种场景时不加载 GSAP。
// 浏览器里的接线在 start.ts；这个文件不直接碰 window，方便测试。
import {
  createSceneClock,
  type ClockEnvironment,
  type SceneClock,
} from './clock';
import {
  isClockScene,
  type ClockScene,
  type Gsap,
  type SceneBuild,
  type SceneDefinition,
} from './define';
import { SCENE_MODE_ATTRIBUTE, type SceneLayout, type SceneMode } from './mode';
import type { SceneLoader, SceneModule } from './registry';

/** 场景的外层：高度是若干个屏高，滚过它的这一段就是进度 0 到 1 */
export const SCENE_SELECTOR = '[data-scene]';
/** 外层里面固定在屏幕上的那一层 */
export const STICKY_SELECTOR = '[data-scene-sticky]';
/**
 * 时间线建好以后记在外层上。动效模式下 GSAP 还没下载完的那一小会儿没有这个属性，
 * 样式可以靠它把「进度 0 时不该露面」的东西先藏着。
 */
export const SCENE_READY_ATTRIBUTE = 'data-scene-ready';
/** 按时间自己播的场景，外层上记着它（Scene.astro 的 clock）。运行时据此决定要不要加载 GSAP */
export const SCENE_CLOCK_ATTRIBUTE = 'data-scene-clock';

/**
 * 手机上（767 以下）这一屏怎么办，记在外层上（Scene.astro 的 phone，P-02 加）：
 * - same：和桌面同一种（绑滚动还是按时间自己播都照桌面），场景模块有 phone 导出就用它，没有就用默认导出；
 * - clock：手机上换成按时间自己播、一个屏高，用场景模块的 phone 导出（defineClockScene）；
 * - still：手机上不动，就是静态帧那一帧，占一屏（design/motion.md「手机版」）。
 */
export const SCENE_PHONE_ATTRIBUTE = 'data-scene-phone';

export type ScenePhone = 'same' | 'clock' | 'still';

/**
 * 窗口 768 以上时这一屏的画面慢几秒追上滚动，记在外层上（Scene.astro 的 scrub，F-02 加，#114）。
 * 没写就是跟手。767 以下一律跟手：手指滑动本来就是连续的
 * （design/motion.md「通用规则」的「进度跟不跟手」）
 */
export const SCENE_SCRUB_ATTRIBUTE = 'data-scene-scrub';

export interface GsapBundle {
  gsap: Gsap;
  /** 只用来注册成插件 */
  ScrollTrigger: object;
}

export interface SceneRuntimeOptions {
  /** <html>：这一页是动效还是静态帧记在它上面 */
  root: HTMLElement;
  /** 页面上所有场景的外层 */
  scenes: HTMLElement[];
  /** 场景名 → 加载这个场景模块的函数 */
  loaders: ReadonlyMap<string, SceneLoader>;
  /** 现在该是哪一种 */
  readMode(): SceneMode;
  /** 现在按哪一套排（767 以下是手机）。不给就当桌面 */
  readLayout?(): SceneLayout;
  /** 环境变了（窗口跨过 767/768、开关「减少动态效果」）时调用 onChange */
  watchMode(onChange: () => void): void;
  /** 加载 GSAP 和 ScrollTrigger。只在动效模式下、页面上有绑滚动的场景时才会被调用 */
  loadGsap(): Promise<GsapBundle>;
  /** 按时间自己播的场景用的钟要看的浏览器里的东西。页面上有这种场景时必须给 */
  clockEnvironment?: ClockEnvironment;
  /** 出错时报到哪里，默认 console.error */
  report?(error: unknown): void;
}

export interface SceneRuntime {
  /** 按当前环境摆好：动效就加载 GSAP、建时间线；静态帧就什么都不加载 */
  apply(): Promise<void>;
}

/**
 * 这一屏在这一套排法下进度跟不跟手：true 是跟手，数是慢几秒追上（GSAP 的 scrub）。
 * 桌面上看 Scene 的 scrub（04 达人、06 结尾是 0.5），手机上一律跟手
 */
export function scrubOf(
  scene: HTMLElement,
  layout: SceneLayout,
): true | number {
  if (layout === 'phone') return true;
  const seconds = Number(scene.getAttribute(SCENE_SCRUB_ATTRIBUTE));
  return seconds > 0 ? seconds : true;
}

/**
 * 一屏的时间线怎么绑到滚动进度：外层的顶边到屏幕顶边时是 0，外层的底边到屏幕底边时是 1。
 * 只有 scrub，不传 ScrollTrigger 的固定选项。scrub 跟着排法换（scrubOf）：
 * 窗口跨过 767/768 时运行时拆掉重建，绑法也就跟着换了
 */
export function scrollBinding(
  scene: HTMLElement,
  layout: SceneLayout = 'desktop',
) {
  return {
    trigger: scene,
    start: 'top top',
    end: 'bottom bottom',
    scrub: scrubOf(scene, layout),
  } as const;
}

function sceneName(scene: HTMLElement): string {
  return scene.getAttribute('data-scene') ?? '';
}

/** 这一屏在手机上怎么办（Scene.astro 的 phone），没写就是 same */
export function phoneKind(scene: HTMLElement): ScenePhone {
  const value = scene.getAttribute(SCENE_PHONE_ATTRIBUTE);
  return value === 'clock' || value === 'still' ? value : 'same';
}

/** 这一屏在这一套排法下是不是按时间自己播 */
function isClockShell(scene: HTMLElement, layout: SceneLayout): boolean {
  if (layout === 'phone' && phoneKind(scene) === 'clock') return true;
  return scene.hasAttribute(SCENE_CLOCK_ATTRIBUTE);
}

/** 这一屏在这一套排法下动不动 */
function runsIn(scene: HTMLElement, layout: SceneLayout): boolean {
  return !(layout === 'phone' && phoneKind(scene) === 'still');
}

/** 这一套排法下用场景模块的哪一个导出 */
function definitionFor(
  scene: HTMLElement,
  module: SceneModule,
  layout: SceneLayout,
): SceneDefinition {
  if (layout !== 'phone') return module.default;
  if (phoneKind(scene) === 'clock' && !module.phone) {
    throw new Error(
      `场景「${sceneName(scene)}」手机上是按时间自己播的（phone="clock"），场景模块要有 phone 导出`,
    );
  }
  return module.phone ?? module.default;
}

function stickyOf(scene: HTMLElement): HTMLElement {
  const sticky = scene.querySelector<HTMLElement>(STICKY_SELECTOR);
  if (!sticky) throw new Error(`场景「${sceneName(scene)}」里没有固定层`);
  return sticky;
}

/** 按时间自己播的场景：给它一个钟，交给场景模块；退回静态帧时先停钟，再让场景模块改回去 */
function bindClockScene(
  scene: HTMLElement,
  definition: ClockScene,
  environment: ClockEnvironment | undefined,
  layout: SceneLayout,
): () => void {
  const name = sceneName(scene);
  if (!isClockShell(scene, layout)) {
    throw new Error(
      layout === 'phone'
        ? `场景「${name}」手机上用的是按时间自己播的（defineClockScene），Scene 要加 clock 或 phone="clock"`
        : `场景「${name}」是按时间自己播的（defineClockScene），Scene 要加 clock`,
    );
  }
  if (!environment) {
    throw new Error(`场景「${name}」按时间自己播，运行时没有拿到钟要用的环境`);
  }
  const clock = createSceneClock(stickyOf(scene), environment);
  try {
    const cleanup = definition.build({
      sticky: stickyOf(scene),
      clock,
      layout,
    });
    return () => {
      clock.destroy();
      cleanup?.();
    };
  } catch (error) {
    clock.destroy();
    throw error;
  }
}

/** 给一个场景建时间线、绑进度，再交给场景模块往上加东西；场景模块要的钟，退回静态帧时先停掉 */
function bindScene(
  gsap: Gsap,
  scene: HTMLElement,
  build: SceneBuild,
  environment: ClockEnvironment | undefined,
  layout: SceneLayout,
): (() => void) | void {
  const name = sceneName(scene);
  if (isClockShell(scene, layout)) {
    throw new Error(
      `场景「${name}」的 Scene 加了 clock，场景模块却是绑滚动进度的（defineScene）`,
    );
  }
  const sticky = stickyOf(scene);

  const timeline = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: scrollBinding(scene, layout),
  });

  // 一段从 0 到 1 的空动画：把时间线的总长撑到 1，顺带把进度报给 onProgress 登记的函数
  const state = { progress: 0 };
  const renders: ((progress: number) => void)[] = [];
  timeline.to(
    state,
    {
      progress: 1,
      duration: 1,
      ease: 'none',
      onUpdate: () => {
        for (const render of renders) render(state.progress);
      },
    },
    0,
  );

  const clocks: SceneClock[] = [];
  const stopClocks = () => {
    for (const clock of clocks) clock.destroy();
  };
  let cleanup: (() => void) | void;
  try {
    cleanup = build({
      sticky,
      gsap,
      timeline,
      layout,
      onProgress(render) {
        renders.push(render);
        render(state.progress);
      },
      createClock() {
        if (!environment) {
          throw new Error(
            `场景「${name}」要了一个钟，运行时没有拿到钟要用的环境`,
          );
        }
        const clock = createSceneClock(sticky, environment);
        clocks.push(clock);
        return clock;
      },
    });

    const length = timeline.duration();
    if (length > 1.000001) {
      throw new Error(
        `场景「${name}」的时间线总长是 ${length}，超过了 1：位置和时长要按进度（0 到 1）写`,
      );
    }
  } catch (error) {
    stopClocks();
    throw error;
  }
  if (clocks.length === 0) return cleanup;
  return () => {
    stopClocks();
    cleanup?.();
  };
}

export function createSceneRuntime(options: SceneRuntimeOptions): SceneRuntime {
  const report = options.report ?? ((error: unknown) => console.error(error));
  const setMode = (mode: SceneMode) =>
    options.root.setAttribute(SCENE_MODE_ATTRIBUTE, mode);

  // 每次重新摆都换一个号：加载到一半环境又变了的那一次，回来时发现号不对就作废
  let turn = 0;
  let teardown: (() => void) | undefined;

  async function loadBuilds(
    scenes: HTMLElement[],
    layout: SceneLayout,
  ): Promise<SceneDefinition[]> {
    return Promise.all(
      scenes.map(async (scene) => {
        const name = sceneName(scene);
        const load = options.loaders.get(name);
        if (!load)
          throw new Error(`场景「${name}」没有对应的 ${name}.scene.ts`);
        return definitionFor(scene, await load(), layout);
      }),
    );
  }

  async function apply(): Promise<void> {
    const current = ++turn;
    teardown?.();
    teardown = undefined;

    const mode = options.readMode();
    const layout = options.readLayout?.() ?? 'desktop';
    setMode(mode);
    // 手机上不动的屏（phone="still"）不加载它的场景模块，照静态帧排
    const scenes = options.scenes.filter((scene) => runsIn(scene, layout));
    if (mode === 'static' || scenes.length === 0) return;

    try {
      // 页面上要动的全是按时间自己播的场景时不加载 GSAP
      const needsGsap = scenes.some((scene) => !isClockShell(scene, layout));
      const [bundle, builds] = await Promise.all([
        needsGsap ? options.loadGsap() : null,
        loadBuilds(scenes, layout),
      ]);
      if (current !== turn) return;

      // 绑滚动的场景建在一个 GSAP context 里：退回静态帧时一次还原所有样式、停掉所有时间线
      bundle?.gsap.registerPlugin(bundle.ScrollTrigger);
      const context = bundle?.gsap.context(() => {});
      const cleanups: (() => void)[] = [];
      teardown = () => {
        context?.revert();
        for (const cleanup of cleanups) cleanup();
        for (const scene of options.scenes) {
          scene.removeAttribute(SCENE_READY_ATTRIBUTE);
        }
      };
      const bindAll = () => {
        scenes.forEach((scene, index) => {
          const definition = builds[index]!;
          let cleanup: (() => void) | void;
          if (isClockScene(definition)) {
            cleanup = bindClockScene(
              scene,
              definition,
              options.clockEnvironment,
              layout,
            );
          } else {
            if (!bundle) {
              throw new Error(
                `场景「${sceneName(scene)}」是绑滚动进度的（defineScene），Scene 却加了 clock${layout === 'phone' ? ' 或 phone="clock"' : ''}`,
              );
            }
            cleanup = bindScene(
              bundle.gsap,
              scene,
              definition,
              options.clockEnvironment,
              layout,
            );
          }
          if (cleanup) cleanups.push(cleanup);
          scene.setAttribute(SCENE_READY_ATTRIBUTE, '');
        });
      };
      if (context) context.add(bindAll);
      else bindAll();
    } catch (error) {
      if (current !== turn) return;
      // GSAP 没加载成功，或者某个场景写错了：整页退回静态帧，不留半截动效
      teardown?.();
      teardown = undefined;
      setMode('static');
      report(error);
    }
  }

  options.watchMode(() => void apply());
  return { apply };
}
