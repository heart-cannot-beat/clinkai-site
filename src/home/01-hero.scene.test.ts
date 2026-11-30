import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { gsap } from 'gsap';
import { Window } from 'happy-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneMode } from '../scenes/mode';
import {
  createSceneRuntime,
  SCENE_READY_ATTRIBUTE,
  SCENE_SELECTOR,
} from '../scenes/runtime';
import { sound } from '../scenes/sound';
import heroScene from './01-hero.scene';
import HeroScreen from './HeroScreen.astro';
import { legendProgress } from './hero-motion';

// 首屏的场景模块（M-02）接到骨架的运行时上：真的 HeroScreen、真的 GSAP 内核，
// ScrollTrigger 换成假的（和 src/scenes/runtime.test.ts 一样），测试自己把时间线拨到某个进度代替滚动。

const timelines: gsap.core.Timeline[] = [];

class ScrollTrigger {
  static headless = true;

  static create(_vars: unknown, animation: gsap.core.Timeline) {
    animation.pause();
    timelines.push(animation);
  }
}

let html = '';

beforeAll(async () => {
  const container = await AstroContainer.create();
  html = await container.renderToString(HeroScreen);
});

beforeEach(() => {
  timelines.length = 0;
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function open() {
  const window = new Window({ width: 1440, height: 900 });
  const document = window.document as unknown as Document;
  document.body.innerHTML = html;
  const root = document.documentElement;
  const scenes = [...document.querySelectorAll<HTMLElement>(SCENE_SELECTOR)];
  const still = document.body.innerHTML;
  let mode: SceneMode = 'motion';
  let notify = () => {};
  const report = vi.fn();
  const runtime = createSceneRuntime({
    root,
    scenes,
    loaders: new Map([['01-hero', async () => ({ default: heroScene })]]),
    readMode: () => mode,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap: async () => ({ gsap, ScrollTrigger }),
    report,
  });
  await runtime.apply();

  return {
    document,
    scene: scenes[0]!,
    still,
    report,
    scrub(progress: number) {
      timelines[0]!.progress(progress);
    },
    async switchTo(next: SceneMode) {
      mode = next;
      notify();
      await settle();
    },
  };
}

describe('首屏接到运行时上', () => {
  it('首屏是一个场景，名字叫 01-hero', () => {
    expect(html).toMatch(/data-scene="01-hero"/);
  });

  it('动效模式：场景建好，补上声音开关；没出错', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
    expect(page.document.querySelectorAll('button.sound-toggle')).toHaveLength(
      1,
    );
  });

  it('时间线拨到哪，图例和大字就到哪；往回拨原样倒回去', async () => {
    const page = await open();
    const lit = () =>
      [...page.document.querySelectorAll<HTMLElement>('[data-hero-row]')]
        .filter((row) => row.dataset.state === 'on')
        .map((row) => row.dataset.heroWord);
    const word = () =>
      page.document.querySelector('.hero-word-roll')!.textContent;

    page.scrub(legendProgress(3));
    expect(lit()).toEqual(['CREATORS.']);
    expect(word()).toBe('CREATORS.');

    page.scrub(1);
    expect(lit()).toEqual([]);
    expect(word()).toBe('LAYER.');

    page.scrub(legendProgress(3));
    expect(lit()).toEqual(['CREATORS.']);
  });

  it('没点开关之前声音是关的', async () => {
    await open();

    expect(sound.on).toBe(false);
  });

  it('环境变了退回静态帧（比如开了「减少动态效果」）：HTML 和静态帧一字不差', async () => {
    const page = await open();
    page.scrub(legendProgress(2));

    await page.switchTo('static');

    expect(page.report).not.toHaveBeenCalled();
    expect(page.document.body.innerHTML).toBe(page.still);
  });
});
