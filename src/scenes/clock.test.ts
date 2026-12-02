// 按时间自己播的场景（W-01，#54 加）：钟本身，和运行时怎么接它。
// 浏览器里的视口、页面可见、动画帧都换成假的（test-helpers.ts 的 fakeClockEnvironment）。
import { gsap } from 'gsap';
import { Window } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import { createSceneClock, MAX_STEP, START_RATIO } from './clock';
import {
  defineClockScene,
  defineScene,
  type ClockSceneBuild,
  type SceneDefinition,
} from './define';
import { SCENE_MODE_ATTRIBUTE, type SceneMode } from './mode';
import {
  createSceneRuntime,
  SCENE_CLOCK_ATTRIBUTE,
  SCENE_READY_ATTRIBUTE,
  type GsapBundle,
} from './runtime';
import { fakeClockEnvironment } from './test-helpers';

function clockOn() {
  const fake = fakeClockEnvironment();
  const target = new Window().document.createElement('div');
  const clock = createSceneClock(
    target as unknown as Element,
    fake.environment,
  );
  const times: number[] = [];
  clock.onFrame((time) => times.push(time));
  return { fake, clock, times, last: () => times[times.length - 1] };
}

describe('钟：固定层六成进了视口时开始走', () => {
  it('之前一直是 0，不要动画帧', () => {
    const { fake, clock, times } = clockOn();

    expect(fake.thresholds).toEqual([[0, START_RATIO]]);
    expect(times).toEqual([0]);
    fake.showRatio(0.3);
    fake.advance(500);

    expect(clock.started).toBe(false);
    expect(clock.time).toBe(0);
    expect(fake.running()).toBe(false);
  });

  it('露出六成那一刻开始，开始时通知一次；时间按动画帧往前走', () => {
    const { fake, clock, last } = clockOn();
    const started = vi.fn();
    clock.onStart(started);

    fake.showRatio(0.6);
    expect(started).toHaveBeenCalledTimes(1);
    fake.advance(1000);

    expect(clock.started).toBe(true);
    // 第一帧不算时间
    expect(last()).toBe(1000 - 16);
    fake.showRatio(1);
    fake.showRatio(0.6);
    expect(started).toHaveBeenCalledTimes(1);

    // 已经开始了再登记：马上通知
    const late = vi.fn();
    clock.onStart(late);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('滚走了（不在视口里）就停；回来时露出一点就接着走，不跳一截', () => {
    const { fake, clock } = clockOn();
    fake.showRatio(1);
    fake.advance(500);
    const before = clock.time;

    fake.showRatio(0);
    fake.advance(5000);
    expect(clock.time).toBe(before);
    expect(fake.running()).toBe(false);

    fake.showRatio(0.2);
    fake.advance(16);
    expect(clock.time).toBe(before);
    fake.advance(160);
    expect(clock.time).toBe(before + 160);
  });

  it('切到别的标签页就停，切回来接着走，不跳一截', () => {
    const { fake, clock } = clockOn();
    fake.showRatio(1);
    fake.advance(500);
    const before = clock.time;

    fake.setPageVisible(false);
    fake.advance(60_000);
    expect(clock.time).toBe(before);

    fake.setPageVisible(true);
    fake.advance(16 * 11);
    expect(clock.time).toBe(before + 160);
  });

  it('两帧隔得再久，一帧最多算 50 毫秒', () => {
    const { fake, clock } = clockOn();
    fake.showRatio(1);
    fake.advance(16);
    fake.advance(2000, 2000);

    expect(clock.time).toBe(MAX_STEP);
  });

  it('暂停：时间停住，画面不再更新；继续接着走', () => {
    const { fake, clock, times } = clockOn();
    fake.showRatio(1);
    fake.advance(320);
    const before = clock.time;
    const frames = times.length;

    clock.pause();
    expect(clock.paused).toBe(true);
    fake.advance(3000);
    expect(clock.time).toBe(before);
    expect(times).toHaveLength(frames);

    clock.resume();
    fake.advance(16 * 6);
    expect(clock.time).toBe(before + 80);
  });

  it('running：开始了、在视口里、页面可见、没按暂停时才是 true（#56）', () => {
    const { fake, clock } = clockOn();
    expect(clock.running).toBe(false);
    fake.showRatio(0.6);
    expect(clock.running).toBe(true);
    clock.pause();
    expect(clock.running).toBe(false);
    clock.resume();
    fake.setPageVisible(false);
    expect(clock.running).toBe(false);
    fake.setPageVisible(true);
    fake.showRatio(0);
    expect(clock.running).toBe(false);
    fake.showRatio(0.2);
    expect(clock.running).toBe(true);
  });

  it('onRunChange：走、停换了的时候通知（#78，产品页第 3 屏的视频跟着停、接着播）；没变不通知，停掉时通知一次「停」', () => {
    const { fake, clock } = clockOn();
    const changes: boolean[] = [];
    clock.onRunChange((running) => changes.push(running));

    fake.showRatio(0.3);
    expect(changes).toEqual([]);
    fake.showRatio(0.6);
    fake.showRatio(1);
    expect(changes).toEqual([true]);
    clock.pause();
    clock.pause();
    expect(changes).toEqual([true, false]);
    clock.resume();
    fake.setPageVisible(false);
    fake.setPageVisible(true);
    fake.showRatio(0);
    expect(changes).toEqual([true, false, true, false, true, false]);
    fake.showRatio(1);
    clock.destroy();
    expect(changes).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      false,
    ]);
    fake.showRatio(1);
    expect(changes).toHaveLength(8);
  });

  it('没开始就按了暂停：露出六成时算开始了，但不走', () => {
    const { fake, clock } = clockOn();
    clock.pause();
    fake.showRatio(1);
    fake.advance(500);

    expect(clock.started).toBe(true);
    expect(clock.time).toBe(0);
  });

  it('停掉以后不再要动画帧，也不再看视口和页面', () => {
    const { fake, clock, times } = clockOn();
    fake.showRatio(1);
    fake.advance(100);
    const frames = times.length;

    clock.destroy();
    fake.advance(1000);

    expect(times).toHaveLength(frames);
    expect(fake.running()).toBe(false);
    expect(fake.watchers()).toEqual({ viewport: 0, page: 0 });
  });
});

// ---------- 运行时怎么接 ----------

class ScrollTrigger {
  static headless = true;
  static create(_vars: unknown, animation: gsap.core.Timeline) {
    animation.pause();
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(options: {
  scenes: { name: string; clock: boolean; definition: SceneDefinition }[];
  withEnvironment?: boolean;
}) {
  const document = new Window().document;
  document.body.innerHTML = options.scenes
    .map(
      ({ name, clock }) =>
        `<div data-scene="${name}"${clock ? ` ${SCENE_CLOCK_ATTRIBUTE}` : ''}><div data-scene-sticky></div></div>`,
    )
    .join('');
  const root = document.documentElement as unknown as HTMLElement;
  const scenes = [
    ...document.querySelectorAll('[data-scene]'),
  ] as unknown as HTMLElement[];
  const fake = fakeClockEnvironment();
  let mode: SceneMode = 'motion';
  let notify = () => {};
  const loadGsap = vi.fn(async (): Promise<GsapBundle> => ({
    gsap,
    ScrollTrigger,
  }));
  const report = vi.fn();
  const runtime = createSceneRuntime({
    root,
    scenes,
    loaders: new Map(
      options.scenes.map(({ name, definition }) => [
        name,
        async () => ({ default: definition }),
      ]),
    ),
    readMode: () => mode,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap,
    clockEnvironment:
      options.withEnvironment === false ? undefined : fake.environment,
    report,
  });
  return {
    root,
    scenes,
    runtime,
    fake,
    loadGsap,
    report,
    mode: () => root.getAttribute(SCENE_MODE_ATTRIBUTE),
    async switchTo(next: SceneMode) {
      mode = next;
      notify();
      await settle();
    },
  };
}

describe('运行时：按时间自己播的场景', () => {
  it('页面上全是这种场景时不加载 GSAP；场景模块拿到固定层和钟', async () => {
    const build = vi.fn<ClockSceneBuild>();
    const page = setup({
      scenes: [
        { name: 'wall', clock: true, definition: defineClockScene(build) },
      ],
    });

    await page.runtime.apply();

    expect(page.loadGsap).not.toHaveBeenCalled();
    expect(build).toHaveBeenCalledTimes(1);
    const { sticky, clock } = build.mock.calls[0]![0];
    expect(sticky.hasAttribute('data-scene-sticky')).toBe(true);
    expect(clock.time).toBe(0);
    expect(page.scenes[0]!.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
    expect(page.report).not.toHaveBeenCalled();
  });

  it('和绑滚动的场景在同一页：照样加载 GSAP，两种各绑各的', async () => {
    const clockBuild = vi.fn<ClockSceneBuild>();
    const scrollBuild = vi.fn();
    const page = setup({
      scenes: [
        { name: 'hero', clock: false, definition: defineScene(scrollBuild) },
        { name: 'wall', clock: true, definition: defineClockScene(clockBuild) },
      ],
    });

    await page.runtime.apply();

    expect(page.loadGsap).toHaveBeenCalledTimes(1);
    expect(scrollBuild).toHaveBeenCalledTimes(1);
    expect(clockBuild).toHaveBeenCalledTimes(1);
    expect(page.report).not.toHaveBeenCalled();
  });

  it('退回静态帧时：钟停掉，场景模块的清理函数被调用', async () => {
    const cleanup = vi.fn();
    const frames: number[] = [];
    const page = setup({
      scenes: [
        {
          name: 'wall',
          clock: true,
          definition: defineClockScene(({ clock }) => {
            clock.onFrame((time) => frames.push(time));
            return cleanup;
          }),
        },
      ],
    });
    await page.runtime.apply();
    page.fake.showRatio(1);
    page.fake.advance(200);

    await page.switchTo('static');
    const count = frames.length;
    page.fake.advance(1000);

    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(count);
    expect(page.fake.running()).toBe(false);
    expect(page.scenes[0]!.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(false);
  });

  it.each([
    [
      'Scene 没加 clock，模块却是按时间播的',
      false,
      defineClockScene(() => {}),
      'Scene 要加 clock',
    ],
    [
      'Scene 加了 clock，模块却是绑滚动的',
      true,
      defineScene(() => {}),
      'Scene 却加了 clock',
    ],
  ])(
    '%s：整页退回静态帧，错误报出来',
    async (_, clock, definition, message) => {
      const page = setup({ scenes: [{ name: 'wall', clock, definition }] });

      await page.runtime.apply();

      expect(page.mode()).toBe('static');
      expect(page.report).toHaveBeenCalledTimes(1);
      expect(String(page.report.mock.calls[0]![0])).toContain(message);
    },
  );

  it('场景模块出错：钟停掉，整页退回静态帧', async () => {
    const page = setup({
      scenes: [
        {
          name: 'wall',
          clock: true,
          definition: defineClockScene(({ clock }) => {
            clock.onFrame(() => {});
            throw new Error('找不到墙');
          }),
        },
      ],
    });

    await page.runtime.apply();
    page.fake.showRatio(1);

    expect(page.mode()).toBe('static');
    expect(page.fake.running()).toBe(false);
    expect(page.fake.watchers()).toEqual({ viewport: 0, page: 0 });
  });

  it('运行时没拿到钟要用的环境：退回静态帧', async () => {
    const page = setup({
      scenes: [
        { name: 'wall', clock: true, definition: defineClockScene(() => {}) },
      ],
      withEnvironment: false,
    });

    await page.runtime.apply();

    expect(page.mode()).toBe('static');
    expect(String(page.report.mock.calls[0]![0])).toContain('钟要用的环境');
  });
});
