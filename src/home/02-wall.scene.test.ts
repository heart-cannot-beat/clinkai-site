import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { gsap } from 'gsap';
import { Window } from 'happy-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SOUND_TOGGLE_LABEL } from '../data/site';
import type { SceneMode } from '../scenes/mode';
import {
  createSceneRuntime,
  SCENE_READY_ATTRIBUTE,
  SCENE_SELECTOR,
  STICKY_SELECTOR,
} from '../scenes/runtime';
import { withoutSoundToggle } from '../scenes/test-helpers';
import { versionWall } from '../wall';
import wallScene from './02-wall.scene';
import WallScreen from './WallScreen.astro';

// 第 2 屏的场景模块（M-03）接到骨架的运行时上：真的 WallScreen、真的 GSAP 内核，
// ScrollTrigger 换成假的（和 src/scenes/runtime.test.ts 一样），测试自己把时间线拨到某个进度代替滚动。
// 每张小图怎么飞和小样比对在 wall-motion.test.ts；这里看页面上改得对不对、能不能原样倒回去。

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
  html = await container.renderToString(WallScreen);
});

beforeEach(() => {
  timelines.length = 0;
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function open() {
  const window = new Window({ width: 1440, height: 900 });
  const document = window.document as unknown as Document;
  document.body.innerHTML = html;
  const scenes = [...document.querySelectorAll<HTMLElement>(SCENE_SELECTOR)];
  const sticky = document.querySelector<HTMLElement>(STICKY_SELECTOR)!;
  const still = document.body.innerHTML;
  const stillSticky = sticky.innerHTML;
  let mode: SceneMode = 'motion';
  let notify = () => {};
  const report = vi.fn();
  const runtime = createSceneRuntime({
    root: document.documentElement,
    scenes,
    loaders: new Map([['02-wall', async () => ({ default: wallScene })]]),
    readMode: () => mode,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap: async () => ({ gsap, ScrollTrigger }),
    report,
  });
  await runtime.apply();

  const tiles = [...sticky.querySelectorAll<HTMLElement>('[data-tile]')];
  return {
    scene: scenes[0]!,
    sticky,
    tiles,
    still,
    stillSticky,
    report,
    scrub(progress: number) {
      timelines[0]!.progress(progress);
    },
    visible: () => tiles.filter((tile) => tile.style.visibility !== 'hidden'),
    counter: () => [
      sticky.querySelector('[data-counter-value]')!.textContent,
      sticky.querySelectorAll('[data-counter-line]')[1]!.textContent,
    ],
    async switchTo(next: SceneMode) {
      mode = next;
      notify();
      await settle();
    },
  };
}

describe('第 2 屏接到运行时上', () => {
  it('第 2 屏是一个场景，名字叫 02-wall，外层 5.2 个屏高（小样是 520vh）', () => {
    expect(html).toMatch(
      /data-scene="02-wall"[^>]*style="--scene-length: 5\.2"[\s\S]*data-scene-sticky[\s\S]*data-screen="02-wall"/,
    );
  });

  it('画布在动效模式下不裁边（墙要放大盖满屏幕）', () => {
    expect(html).toMatch(/<section[^>]*data-screen="02-wall"[^>]*data-bleed/);
  });

  it('动效模式：场景建好，没出错', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
    expect(page.tiles).toHaveLength(versionWall.tiles.length);
  });

  it('进度 0：只有母版，在屏幕正中、放大；计数 1、1 种语言、1 种尺寸', async () => {
    const page = await open();
    page.scrub(0);
    const mother = page.sticky.querySelector<HTMLElement>('[data-key-visual]')!;

    expect(page.visible()).toEqual([mother]);
    expect(mother.style.transform).toBe(
      'translate3d(36px, 30px, 0) scale(1.24)',
    );
    expect(page.counter()).toEqual(['1', '1 种语言 · 1 种尺寸 · 示例']);
  });

  it('飞到一半：有的在飞（带纵深、倾斜、模糊），有的还没出发，计数在 1 和 40 之间', async () => {
    const page = await open();
    page.scrub(0.45);
    const flying = page.tiles.filter((tile) =>
      tile.style.transform.includes('rotateX'),
    );
    const count = Number(page.counter()[0]);

    expect(page.visible().length).toBeGreaterThan(1);
    expect(page.visible().length).toBeLessThan(page.tiles.length);
    expect(flying.length).toBeGreaterThan(0);
    expect(flying.some((tile) => tile.style.filter.startsWith('blur('))).toBe(
      true,
    );
    expect(count).toBeGreaterThan(1);
    expect(count).toBeLessThan(40);
  });

  it('进度 1：除了声音开关，和静态帧一字不差，所有小图没有残留的倾斜和模糊', async () => {
    const page = await open();
    page.scrub(0.5);
    page.scrub(1);

    expect(withoutSoundToggle(page.sticky)).toBe(page.stillSticky);
    expect(page.counter()).toEqual(['40', '7 种语言 · 4 种尺寸 · 示例']);
  });

  it('往回滚能原样倒回去：滚到底再回到同一个进度，画面和第一次一样', async () => {
    const page = await open();
    const snapshot = () =>
      page.tiles.map((tile) => [
        tile.style.visibility,
        tile.style.opacity,
        tile.style.transform,
      ]);

    page.scrub(0.4);
    const forward = snapshot();
    const forwardCounter = page.counter();
    page.scrub(1);
    page.scrub(0.7);
    page.scrub(0.4);

    expect(snapshot()).toEqual(forward);
    expect(page.counter()).toEqual(forwardCounter);

    page.scrub(0);
    expect(page.visible()).toHaveLength(1);
    expect(page.counter()).toEqual(['1', '1 种语言 · 1 种尺寸 · 示例']);
  });

  it('模糊变化不到 0.4px 不重写', async () => {
    const page = await open();
    page.scrub(0.45);
    const before = page.tiles.map((tile) => tile.style.filter);
    page.scrub(0.4501);

    expect(page.tiles.map((tile) => tile.style.filter)).toEqual(before);
  });

  it('环境变了退回静态帧（比如开了「减少动态效果」）：HTML 和静态帧一字不差', async () => {
    const page = await open();
    page.scrub(0.45);

    await page.switchTo('static');

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.ownerDocument.body.innerHTML).toBe(page.still);
  });
});

describe('声音开关（M-10）', () => {
  it('左下角圆点换成全站同一个声音开关：重复出现的那几个之一，对读屏隐藏、不进 Tab 顺序', async () => {
    const page = await open();
    const toggles = page.sticky.querySelectorAll<HTMLElement>(
      'button.sound-toggle',
    );
    const dot = page.sticky.querySelector<HTMLElement>('[data-sound-dot]')!;

    expect(toggles).toHaveLength(1);
    expect(toggles[0]!.getAttribute('aria-label')).toBe(SOUND_TOGGLE_LABEL);
    expect(toggles[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(toggles[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(toggles[0]!.tabIndex).toBe(-1);
    expect(dot.hidden).toBe(true);
    expect(dot.nextElementSibling).toBe(toggles[0]);
  });
});
