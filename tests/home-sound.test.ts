import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SOUND_TOGGLE_LABEL } from '../src/data/site';
import IndexPage from '../src/pages/index.astro';
import type { SceneTimeline } from '../src/scenes/define';
import type { SceneMode } from '../src/scenes/mode';
import { fakeClockEnvironment } from '../src/scenes/test-helpers';

// 首页的声音（M-10，#38）：五屏一起接到骨架的运行时上（真的场景模块、真的 GSAP 内核，
// ScrollTrigger 换成假的；按时间自己播的版本墙用假的钟），浏览器的音频上下文换成假的，只记下建了几个、发了几个音。
// - 各屏左下角的圆点是同一个开关；第 6 屏的设计稿没有圆点，也就没有开关。
// - 声音关着时整页滚个来回、版本墙播一整圈，不响，也不创建音频上下文。
// - 开着时第 4 屏滚过 0.75、第 6 屏滚过 0.6 各响一声「叮」。
// - 静态帧（手机、微信内置浏览器、「减少动态效果」）下场景模块不加载：没有开关，也没有声音。
// 每个测试重新加载一遍模块，拿到一个新的全站 sound（它记着开没开、建没建过音频上下文）。
// 往回滚、来回抖、跳过整屏这些细节在 src/scenes/sound.test.ts 和第 4、6 屏的场景测试里。

class FakeParam {
  value = 0;
  setValueAtTime() {}
  exponentialRampToValueAtTime() {}
}

class FakeNode {
  connect() {}
}

const contexts: FakeAudioContext[] = [];

class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 48000;
  destination = new FakeNode();
  oscillators = 0;

  constructor() {
    contexts.push(this);
  }

  async resume() {}
  createGain() {
    return Object.assign(new FakeNode(), { gain: new FakeParam() });
  }
  createDynamicsCompressor() {
    return new FakeNode();
  }
  createOscillator() {
    this.oscillators++;
    return Object.assign(new FakeNode(), {
      type: '',
      frequency: new FakeParam(),
      start() {},
      stop() {},
    });
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() {
    return Object.assign(new FakeNode(), { buffer: null, start() {} });
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), {
      type: '',
      frequency: new FakeParam(),
    });
  }
}

let body = '';

beforeAll(async () => {
  const container = await AstroContainer.create();
  const html = await container.renderToString(IndexPage);
  const window = new Window();
  body = new window.DOMParser().parseFromString(html, 'text/html').body
    .innerHTML;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function open(mode: SceneMode = 'motion') {
  vi.resetModules();
  contexts.length = 0;
  vi.stubGlobal('AudioContext', FakeAudioContext);
  const [{ gsap }, runtime, { sceneLoaders }, { sound }] = await Promise.all([
    import('gsap'),
    import('../src/scenes/runtime'),
    import('../src/scenes/registry'),
    import('../src/scenes/sound'),
  ]);

  const timelines = new Map<string, SceneTimeline>();
  class ScrollTrigger {
    static headless = true;

    static create(vars: { trigger: HTMLElement }, animation: SceneTimeline) {
      animation.pause();
      timelines.set(vars.trigger.dataset.scene ?? '', animation);
    }
  }

  const window = new Window({ width: 1440, height: 900 });
  const document = window.document as unknown as Document;
  document.body.innerHTML = body;
  const scenes = [
    ...document.querySelectorAll<HTMLElement>(runtime.SCENE_SELECTOR),
  ];
  const loaded = vi.fn();
  const loaders = new Map(
    [...sceneLoaders].map(([name, load]) => [
      name,
      () => {
        loaded(name);
        return load();
      },
    ]),
  );
  const report = vi.fn();
  const clock = fakeClockEnvironment();
  await runtime
    .createSceneRuntime({
      root: document.documentElement,
      scenes,
      loaders,
      readMode: () => mode,
      watchMode: () => {},
      loadGsap: async () => ({ gsap, ScrollTrigger }),
      clockEnvironment: clock.environment,
      report,
    })
    .apply();

  const sceneNamed = (name: string) =>
    scenes.find((scene) => scene.dataset.scene === name)!;
  const sticky = (name: string) =>
    sceneNamed(name).querySelector<HTMLElement>(runtime.STICKY_SELECTOR)!;

  return {
    document,
    report,
    loaded,
    sound,
    clock,
    /** 绑滚动进度的那几屏（版本墙按时间自己播，不在里面） */
    scenes: scenes
      .map((scene) => scene.dataset.scene!)
      .filter((name) => timelines.has(name)),
    toggles: () => [
      ...document.querySelectorAll<HTMLElement>('button.sound-toggle'),
    ],
    /** 开关在哪一屏 */
    screenOf: (element: Element) =>
      element.closest<HTMLElement>('[data-screen]')!.dataset.screen,
    /**
     * 把这一屏从 from 一格一格（每格 0.01）拨到 to，像滚过去一样。
     * 拨的时候这一屏当作固定在屏幕上（假的窗口不排版，量出来都是 0）
     */
    walk(name: string, from: number, to: number) {
      const layer = sticky(name);
      layer.getBoundingClientRect = () => ({ top: 0, bottom: 900 }) as DOMRect;
      const timeline = timelines.get(name)!;
      const steps = Math.round(Math.abs(to - from) * 100);
      for (let step = 1; step <= steps; step++) {
        timeline.progress(from + ((to - from) * step) / steps);
      }
    },
  };
}

const click = (button: HTMLElement) =>
  button.dispatchEvent(
    new button.ownerDocument.defaultView!.MouseEvent('click'),
  );

describe('首页的声音开关（M-10）', () => {
  it('动效模式：首屏、版本墙、第 4、5 屏左下角的圆点都换成开关，每屏只画一个点；第 6 屏的设计稿没有圆点，没有开关', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.toggles().map(page.screenOf)).toEqual([
      '01-hero',
      '02-wall-renew',
      '04-creators',
      '05-layers',
    ]);
    const dots = [
      ...page.document.querySelectorAll<HTMLElement>('[data-sound-dot]'),
    ];
    expect(dots.every((dot) => dot.hidden)).toBe(true);
    expect(
      page.document.querySelector(
        '[data-screen="06-ending"] :is([data-sound-dot], .sound-toggle)',
      ),
    ).toBeNull();
  });

  it('键盘和读屏只用首屏那一个；别的几屏和那几屏的菜单按钮一样，是重复出现的', async () => {
    const page = await open();
    const [hero, ...repeated] = page.toggles();

    for (const toggle of page.toggles()) {
      expect(toggle.getAttribute('aria-label')).toBe(SOUND_TOGGLE_LABEL);
      expect(toggle.getAttribute('aria-pressed')).toBe('false');
    }
    expect(hero!.hasAttribute('aria-hidden')).toBe(false);
    expect(hero!.tabIndex).toBe(0);
    for (const toggle of repeated) {
      expect(toggle.getAttribute('aria-hidden')).toBe('true');
      expect(toggle.tabIndex).toBe(-1);
    }
  });

  it('是同一个开关：点第 4 屏的，所有开关一起按下；再点版本墙的，一起抬起', async () => {
    const page = await open();
    const pressed = () =>
      page.toggles().map((toggle) => toggle.getAttribute('aria-pressed'));
    const toggleOn = (screen: string) =>
      page.toggles().find((toggle) => page.screenOf(toggle) === screen)!;

    click(toggleOn('04-creators'));
    await settle();
    expect(page.sound.on).toBe(true);
    expect(pressed()).toEqual(Array(4).fill('true'));

    click(toggleOn('02-wall-renew'));
    await settle();
    expect(page.sound.on).toBe(false);
    expect(pressed()).toEqual(Array(4).fill('false'));
  });
});

describe('首页的「叮」（M-10）', () => {
  it('声音关着：整页每一屏滚到底再滚回来、版本墙播一整圈，一声不响，也不创建音频上下文', async () => {
    const page = await open();

    expect(page.scenes).toEqual([
      '01-hero',
      '04-creators',
      '05-layers',
      '06-ending',
    ]);
    page.clock.showRatio(1);
    page.clock.advance(25_000, 50);
    for (const name of page.scenes) page.walk(name, 0, 1);
    for (const name of [...page.scenes].reverse()) page.walk(name, 1, 0);

    expect(page.sound.on).toBe(false);
    expect(contexts).toHaveLength(0);
  });

  it('开着声音：第 4 屏滚过句号落定响一声，第 6 屏滚过句号落定再响一声；往回滚不响', async () => {
    const page = await open();
    click(page.toggles()[0]!);
    await settle();
    expect(contexts).toHaveLength(1);
    const context = contexts[0]!;
    const clink = vi.spyOn(page.sound, 'clink');
    // 一声「叮」是四个泛音
    const rings = () =>
      clink.mock.calls.filter(
        ([pitch, volume]) => pitch === 0.5 && volume === 0.55,
      ).length;

    let before = context.oscillators;
    page.walk('04-creators', 0, 0.74);
    expect(rings()).toBe(0);
    page.walk('04-creators', 0.74, 0.75);
    expect(rings()).toBe(1);
    expect(context.oscillators - before).toBe(4);
    page.walk('04-creators', 0.75, 1);

    before = context.oscillators;
    page.walk('06-ending', 0, 0.59);
    expect(rings()).toBe(1);
    page.walk('06-ending', 0.59, 0.6);
    expect(rings()).toBe(2);
    expect(context.oscillators - before).toBe(4);
    page.walk('06-ending', 0.6, 1);

    page.walk('06-ending', 1, 0);
    page.walk('04-creators', 1, 0);
    expect(rings()).toBe(2);
  });
});

describe('版本墙这一屏不响（design/motion.md「02 版本墙：自己翻新」）', () => {
  it('开着声音，进场、三轮翻新、翻回第 1 轮，一声不响', async () => {
    const page = await open();
    click(page.toggles()[0]!);
    await settle();
    const clink = vi.spyOn(page.sound, 'clink');

    page.clock.showRatio(1);
    page.clock.advance(25_000, 50);

    expect(page.sound.on).toBe(true);
    expect(clink).not.toHaveBeenCalled();
  });
});

describe('静态帧（手机、微信内置浏览器、「减少动态效果」）', () => {
  it('场景模块不加载：没有可点的开关，圆点照静态帧的样子；也没有音频上下文', async () => {
    const page = await open('static');

    expect(page.loaded).not.toHaveBeenCalled();
    expect(page.toggles()).toHaveLength(0);
    const dots = [
      ...page.document.querySelectorAll<HTMLElement>('[data-sound-dot]'),
    ];
    expect(dots.length).toBeGreaterThan(0);
    expect(dots.every((dot) => !dot.hidden)).toBe(true);
    expect(contexts).toHaveLength(0);
  });
});
