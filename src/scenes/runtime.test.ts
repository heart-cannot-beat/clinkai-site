// 场景运行时的测试。GSAP 的内核是真的（时间线怎么算是真的），ScrollTrigger 换成一个假的：
// 它只记下运行时传给它的绑定方式；测试自己把时间线拨到某个进度，代替真的滚动。
// 真的滚动、真的 sticky 在浏览器里看（示例页 /parts/scene/，证据在 PR 里）。
import { gsap } from 'gsap';
import { Window } from 'happy-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClockEnvironment } from './clock';
import { defineClockScene, type SceneBuild } from './define';
import { SCENE_MODE_ATTRIBUTE, type SceneLayout, type SceneMode } from './mode';
import type { SceneModule } from './registry';
import {
  createSceneRuntime,
  type GsapBundle,
  SCENE_READY_ATTRIBUTE,
  SCENE_SCRUB_ATTRIBUTE,
  scrollBinding,
  STICKY_SELECTOR,
} from './runtime';
import { fakeClockEnvironment } from './test-helpers';

interface Binding {
  vars: Record<string, unknown>;
  animation: gsap.core.Timeline;
}

const bindings: Binding[] = [];

// GSAP 按插件的名字登记，所以这个类必须叫 ScrollTrigger
class ScrollTrigger {
  // 测试跑在 Node 里，没有 window：GSAP 只登记标了 headless 的插件
  static headless = true;

  static create(vars: Record<string, unknown>, animation: gsap.core.Timeline) {
    // 真的 ScrollTrigger 也会接管时间线：不让它自己随时间往前走
    animation.pause();
    bindings.push({ vars, animation });
  }
}

const realGsap = async (): Promise<GsapBundle> => ({ gsap, ScrollTrigger });

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(options: {
  mode?: SceneMode;
  /** 场景名 → 场景模块 */
  builds: Record<string, SceneBuild>;
  /** 页面上有哪些场景；不写就是 builds 里的全部 */
  onPage?: string[];
  loadGsap?: () => Promise<GsapBundle>;
  /** 场景模块要钟时用的假浏览器（#68） */
  clockEnvironment?: ClockEnvironment;
}) {
  const document = new Window().document;
  const names = options.onPage ?? Object.keys(options.builds);
  document.body.innerHTML = names
    .map(
      (name) => `<div data-scene="${name}"><div data-scene-sticky></div></div>`,
    )
    .join('');
  const root = document.documentElement as unknown as HTMLElement;
  const scenes = [
    ...document.querySelectorAll('[data-scene]'),
  ] as unknown as HTMLElement[];

  let mode = options.mode ?? 'motion';
  let notify = () => {};
  const loadGsap = vi.fn(options.loadGsap ?? realGsap);
  const loaders = new Map(
    Object.entries(options.builds).map(([name, build]) => [
      name,
      vi.fn(async () => ({ default: build })),
    ]),
  );
  const report = vi.fn();

  const runtime = createSceneRuntime({
    root,
    scenes,
    loaders,
    readMode: () => mode,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap,
    clockEnvironment: options.clockEnvironment,
    report,
  });

  return {
    root,
    scenes,
    runtime,
    loadGsap,
    loaders,
    report,
    mode: () => root.getAttribute(SCENE_MODE_ATTRIBUTE),
    /** 环境变了：比如窗口拉窄到手机的宽度，或者开关了「减少动态效果」 */
    async switchTo(next: SceneMode) {
      mode = next;
      notify();
      await settle();
    },
  };
}

beforeEach(() => {
  bindings.length = 0;
});

describe('静态帧', () => {
  it('不加载 GSAP，也不加载场景模块', async () => {
    const page = setup({ mode: 'static', builds: { demo: vi.fn() } });

    await page.runtime.apply();

    expect(page.loadGsap).not.toHaveBeenCalled();
    expect(page.loaders.get('demo')).not.toHaveBeenCalled();
    expect(bindings).toHaveLength(0);
    expect(page.mode()).toBe('static');
    expect(page.scenes[0]!.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(false);
  });
});

describe('动效', () => {
  it('每个场景一条时间线，绑在自己外层的滚动进度上：只有 scrub，不用 ScrollTrigger 的固定', async () => {
    const page = setup({ builds: { first: vi.fn(), second: vi.fn() } });

    await page.runtime.apply();

    expect(page.mode()).toBe('motion');
    expect(page.loadGsap).toHaveBeenCalledTimes(1);
    expect(bindings.map((binding) => binding.vars)).toEqual([
      {
        trigger: page.scenes[0],
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
      },
      {
        trigger: page.scenes[1],
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
      },
    ]);
    for (const scene of page.scenes) {
      expect(scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
    }
  });

  it('时间线总长是 1：位置和时长就是进度，默认匀速', async () => {
    const box = { x: 0 };
    const page = setup({
      builds: {
        demo: ({ timeline }) => {
          timeline.to(box, { x: 100, duration: 0.5 }, 0.25);
        },
      },
    });

    await page.runtime.apply();
    const { animation } = bindings[0]!;

    expect(animation.duration()).toBe(1);
    animation.progress(0.1);
    expect(box.x).toBe(0);
    animation.progress(0.5);
    expect(box.x).toBeCloseTo(50);
    animation.progress(0.75);
    expect(box.x).toBeCloseTo(100);
    animation.progress(1);
    expect(box.x).toBeCloseTo(100);
  });

  it('onProgress：登记时先按当前进度调用一次，之后进度每变一次调用一次', async () => {
    const seen: number[] = [];
    const page = setup({
      builds: {
        demo: ({ onProgress }) => onProgress((progress) => seen.push(progress)),
      },
    });

    await page.runtime.apply();
    expect(seen).toEqual([0]);

    bindings[0]!.animation.progress(0.4);
    bindings[0]!.animation.progress(1);

    expect(seen).toHaveLength(3);
    expect(seen[1]).toBeCloseTo(0.4);
    expect(seen[2]).toBe(1);
  });

  it('交给场景模块的是这一屏自己的固定层', async () => {
    const stickies: HTMLElement[] = [];
    const build: SceneBuild = ({ sticky }) => void stickies.push(sticky);
    const page = setup({ builds: { first: build, second: build } });

    await page.runtime.apply();

    expect(stickies).toEqual(
      page.scenes.map((scene) => scene.querySelector(STICKY_SELECTOR)),
    );
  });
});

describe('开着页面时环境变了', () => {
  function movingBox() {
    const box = { x: 0 };
    const cleanup = vi.fn();
    const build: SceneBuild = ({ timeline }) => {
      timeline.fromTo(box, { x: 30 }, { x: 100, duration: 1 }, 0);
      return cleanup;
    };
    return { box, cleanup, build };
  }

  it('变成静态帧：GSAP 改过的值还原，场景自己的清理函数被调用，标记撤掉', async () => {
    const { box, cleanup, build } = movingBox();
    const page = setup({ builds: { demo: build } });
    await page.runtime.apply();
    bindings[0]!.animation.progress(0.5);
    expect(box.x).toBeCloseTo(65);

    await page.switchTo('static');

    expect(page.mode()).toBe('static');
    expect(box.x).toBe(0);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(page.scenes[0]!.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(false);
  });

  it('再变回动效：重新建时间线', async () => {
    const { box, build } = movingBox();
    const page = setup({ builds: { demo: build } });
    await page.runtime.apply();
    await page.switchTo('static');

    await page.switchTo('motion');

    expect(page.mode()).toBe('motion');
    expect(bindings).toHaveLength(2);
    bindings[1]!.animation.progress(1);
    expect(box.x).toBeCloseTo(100);
  });

  it('GSAP 还在下载时变成了静态帧：下载完也不再建时间线', async () => {
    let finishDownload = () => {};
    const page = setup({
      builds: { demo: vi.fn() },
      loadGsap: () =>
        new Promise((resolve) => {
          finishDownload = () => resolve({ gsap, ScrollTrigger });
        }),
    });
    const applying = page.runtime.apply();
    await settle();

    await page.switchTo('static');
    finishDownload();
    await applying;

    expect(page.mode()).toBe('static');
    expect(bindings).toHaveLength(0);
    expect(page.report).not.toHaveBeenCalled();
  });
});

describe('绑滚动的屏也能要一个钟（#68）', () => {
  it('createClock：这一屏自己的钟，看的是自己的固定层；退回静态帧时停掉', async () => {
    const clock = fakeClockEnvironment();
    const times: number[] = [];
    const cleanup = vi.fn();
    const page = setup({
      builds: {
        demo: ({ createClock }) => {
          createClock().onFrame((time) => times.push(time));
          return cleanup;
        },
      },
      clockEnvironment: clock.environment,
    });
    await page.runtime.apply();
    expect(page.report).not.toHaveBeenCalled();

    clock.showRatio(1);
    clock.advance(1000);
    expect(times.at(-1)).toBeGreaterThan(900);
    expect(clock.running()).toBe(true);

    await page.switchTo('static');

    expect(clock.running()).toBe(false);
    expect(clock.watchers()).toEqual({ viewport: 0, page: 0 });
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('运行时没拿到钟要用的环境：整页退回静态帧，报出来', async () => {
    const page = setup({
      builds: {
        demo: ({ createClock }) => {
          createClock();
        },
      },
    });

    await page.runtime.apply();

    expect(page.mode()).toBe('static');
    expect(String(page.report.mock.calls[0]?.[0])).toContain('要了一个钟');
  });

  it('要了钟以后场景模块出错：钟也停掉', async () => {
    const clock = fakeClockEnvironment();
    const page = setup({
      builds: {
        demo: ({ createClock }) => {
          createClock();
          throw new Error('写错了');
        },
      },
      clockEnvironment: clock.environment,
    });

    await page.runtime.apply();

    expect(page.mode()).toBe('static');
    expect(clock.watchers()).toEqual({ viewport: 0, page: 0 });
  });
});

describe('出错时整页退回静态帧', () => {
  it('GSAP 没加载成功', async () => {
    const failure = new Error('下载失败');
    const page = setup({
      builds: { demo: vi.fn() },
      loadGsap: () => Promise.reject(failure),
    });

    await page.runtime.apply();

    expect(page.mode()).toBe('static');
    expect(page.report).toHaveBeenCalledWith(failure);
    expect(bindings).toHaveLength(0);
  });

  it('页面上的场景没有对应的模块', async () => {
    const page = setup({ builds: {}, onPage: ['ghost'] });

    await page.runtime.apply();

    expect(page.mode()).toBe('static');
    expect(String(page.report.mock.calls[0]?.[0])).toContain('ghost.scene.ts');
  });

  it('有一个场景的时间线超过了 1：前面已经建好的也一起撤掉', async () => {
    const box = { x: 0 };
    const page = setup({
      builds: {
        fine: ({ timeline }) => {
          timeline.fromTo(box, { x: 30 }, { x: 100, duration: 1 }, 0);
        },
        tooLong: ({ timeline }) => {
          timeline.to({}, { duration: 1 }, 0.5);
        },
      },
    });

    await page.runtime.apply();

    expect(page.mode()).toBe('static');
    expect(String(page.report.mock.calls[0]?.[0])).toContain('tooLong');
    expect(box.x).toBe(0);
    for (const scene of page.scenes) {
      expect(scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(false);
    }
  });
});

describe('手机（767 以下，P-02）', () => {
  // 外层带 data-scene-phone 和 data-scene-clock 的页面；模块可以有 phone 导出
  function phonePage(options: {
    layout: SceneLayout;
    scenes: {
      name: string;
      clock?: boolean;
      phone?: 'clock' | 'still';
      /** Scene 的 scrub（F-02） */
      scrub?: number;
      module: SceneModule;
    }[];
    clockEnvironment?: ClockEnvironment;
  }) {
    const document = new Window().document;
    document.body.innerHTML = options.scenes
      .map(
        (scene) =>
          `<div data-scene="${scene.name}"${scene.clock ? ' data-scene-clock' : ''}${
            scene.phone ? ` data-scene-phone="${scene.phone}"` : ''
          }${
            scene.scrub === undefined
              ? ''
              : ` ${SCENE_SCRUB_ATTRIBUTE}="${scene.scrub}"`
          }><div data-scene-sticky></div></div>`,
      )
      .join('');
    const root = document.documentElement as unknown as HTMLElement;
    let layout = options.layout;
    let notify = () => {};
    const loadGsap = vi.fn(realGsap);
    const loaders = new Map(
      options.scenes.map((scene) => [
        scene.name,
        vi.fn(async () => scene.module),
      ]),
    );
    const report = vi.fn();
    const runtime = createSceneRuntime({
      root,
      scenes: [
        ...document.querySelectorAll('[data-scene]'),
      ] as unknown as HTMLElement[],
      loaders,
      readMode: () => 'motion',
      readLayout: () => layout,
      watchMode: (onChange) => {
        notify = onChange;
      },
      loadGsap,
      clockEnvironment:
        options.clockEnvironment ?? fakeClockEnvironment().environment,
      report,
    });
    return {
      runtime,
      loadGsap,
      loaders,
      report,
      mode: () => root.getAttribute(SCENE_MODE_ATTRIBUTE),
      async switchLayout(next: SceneLayout) {
        layout = next;
        notify();
        await settle();
      },
    };
  }

  it('phone="still" 的屏手机上不加载模块、不动；页面上剩下的都是按时间自己播的时不加载 GSAP', async () => {
    const scroll = vi.fn();
    const clock = vi.fn();
    const page = phonePage({
      layout: 'phone',
      scenes: [
        { name: 'ending', phone: 'still', module: { default: scroll } },
        {
          name: 'wall',
          clock: true,
          module: { default: defineClockScene(clock) },
        },
      ],
    });

    await page.runtime.apply();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.mode()).toBe('motion');
    expect(page.loaders.get('ending')).not.toHaveBeenCalled();
    expect(scroll).not.toHaveBeenCalled();
    expect(clock).toHaveBeenCalledWith(
      expect.objectContaining({ layout: 'phone' }),
    );
    expect(page.loadGsap).not.toHaveBeenCalled();
  });

  it('phone="clock"：手机上用模块的 phone 导出，按时间自己播，不加载 GSAP；桌面上照旧绑滚动', async () => {
    const desktop = vi.fn();
    const phone = vi.fn();
    const page = phonePage({
      layout: 'phone',
      scenes: [
        {
          name: 'creators',
          phone: 'clock',
          module: { default: desktop, phone: defineClockScene(phone) },
        },
      ],
    });

    await page.runtime.apply();

    expect(page.report).not.toHaveBeenCalled();
    expect(phone).toHaveBeenCalledTimes(1);
    expect(desktop).not.toHaveBeenCalled();
    expect(page.loadGsap).not.toHaveBeenCalled();

    // 窗口拉宽到 768：拆掉手机的，按桌面重建
    await page.switchLayout('desktop');

    expect(page.report).not.toHaveBeenCalled();
    expect(desktop).toHaveBeenCalledWith(
      expect.objectContaining({ layout: 'desktop' }),
    );
    expect(page.loadGsap).toHaveBeenCalledTimes(1);
  });

  it('phone="clock" 的屏模块没有 phone 导出：整页退回静态帧，报出来', async () => {
    const page = phonePage({
      layout: 'phone',
      scenes: [
        {
          name: 'creators',
          phone: 'clock',
          module: { default: vi.fn<SceneBuild>() },
        },
      ],
    });

    await page.runtime.apply();

    expect(page.mode()).toBe('static');
    expect(page.report).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('phone 导出'),
      }),
    );
  });

  it('没写 phone 的屏手机上和桌面同一种：有 phone 导出用它，没有用默认导出，layout 告诉它是手机', async () => {
    const hero = vi.fn();
    const wallDesktop = vi.fn();
    const wallPhone = vi.fn();
    const page = phonePage({
      layout: 'phone',
      scenes: [
        { name: 'hero', module: { default: hero } },
        {
          name: 'wall',
          clock: true,
          module: {
            default: defineClockScene(wallDesktop),
            phone: defineClockScene(wallPhone),
          },
        },
      ],
    });

    await page.runtime.apply();

    expect(page.report).not.toHaveBeenCalled();
    expect(hero).toHaveBeenCalledWith(
      expect.objectContaining({ layout: 'phone' }),
    );
    expect(wallPhone).toHaveBeenCalledTimes(1);
    expect(wallDesktop).not.toHaveBeenCalled();
    expect(page.loadGsap).toHaveBeenCalledTimes(1);
    expect(bindings).toHaveLength(1);
  });

  it('进度跟不跟手（F-02，#114）：桌面按 Scene 的 scrub 慢 0.5 秒追上，手机上跟手；没写的两边都跟手；窗口跨过 767/768 时跟着换', async () => {
    const page = phonePage({
      layout: 'desktop',
      scenes: [
        { name: 'hero', module: { default: vi.fn<SceneBuild>() } },
        {
          name: 'creators',
          scrub: 0.5,
          module: { default: vi.fn<SceneBuild>() },
        },
      ],
    });
    const scrubs = () => bindings.map((binding) => binding.vars.scrub);

    await page.runtime.apply();
    expect(page.report).not.toHaveBeenCalled();
    expect(scrubs()).toEqual([true, 0.5]);

    // 窗口拉窄到 767：拆掉重建，两屏都跟手
    bindings.length = 0;
    await page.switchLayout('phone');
    expect(page.report).not.toHaveBeenCalled();
    expect(scrubs()).toEqual([true, true]);

    // 再拉宽回来：又是 0.5
    bindings.length = 0;
    await page.switchLayout('desktop');
    expect(scrubs()).toEqual([true, 0.5]);
  });

  it('scrollBinding：只认大于 0 的秒数，别的（没写、0、写错）都当跟手；不给排法就当桌面', () => {
    const document = new Window().document;
    const scene = (scrub?: string) => {
      const element = document.createElement('div');
      if (scrub !== undefined)
        element.setAttribute(SCENE_SCRUB_ATTRIBUTE, scrub);
      return element as unknown as HTMLElement;
    };

    expect(scrollBinding(scene('0.5')).scrub).toBe(0.5);
    expect(scrollBinding(scene('0.5'), 'desktop').scrub).toBe(0.5);
    expect(scrollBinding(scene('0.5'), 'phone').scrub).toBe(true);
    for (const value of [undefined, '', '0', '-1', 'soft']) {
      expect(scrollBinding(scene(value), 'desktop').scrub, value).toBe(true);
    }
  });

  it('phone="still" 的屏在桌面上照常动', async () => {
    const ending = vi.fn();
    const page = phonePage({
      layout: 'desktop',
      scenes: [{ name: 'ending', phone: 'still', module: { default: ending } }],
    });

    await page.runtime.apply();

    expect(ending).toHaveBeenCalledWith(
      expect.objectContaining({ layout: 'desktop' }),
    );
  });
});
