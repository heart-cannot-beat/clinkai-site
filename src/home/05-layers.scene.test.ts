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
import layersScene from './05-layers.scene';
import LayersScreen from './LayersScreen.astro';
import { ROW_LIGHT_PROPERTY, rowLight } from './layers-motion';

// 第 5 屏的场景模块（M-06）接到骨架的运行时上：真的 LayersScreen、真的 GSAP 内核，
// ScrollTrigger 换成假的（和 src/scenes/runtime.test.ts 一样），测试自己把时间线拨到某个进度代替滚动。
// 每一行亮多少的公式在 layers-motion.test.ts；这里看页面上写得对不对、能不能原样倒回去。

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
  html = await container.renderToString(LayersScreen);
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
  const stillSticky = sticky.innerHTML;
  let mode: SceneMode = 'motion';
  let notify = () => {};
  const report = vi.fn();
  const runtime = createSceneRuntime({
    root: document.documentElement,
    scenes,
    loaders: new Map([['05-layers', async () => ({ default: layersScene })]]),
    readMode: () => mode,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap: async () => ({ gsap, ScrollTrigger }),
    report,
  });
  await runtime.apply();

  const rows = [...sticky.querySelectorAll<HTMLElement>('[data-layer-row]')];
  return {
    scene: scenes[0]!,
    sticky,
    stillSticky,
    report,
    rows,
    lights: () =>
      rows.map((row) => row.style.getPropertyValue(ROW_LIGHT_PROPERTY)),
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

describe('第 5 屏接到运行时上', () => {
  it('第 5 屏是一个场景，名字叫 05-layers，外层 2.5 个屏高', () => {
    expect(html).toMatch(
      /data-scene="05-layers"[^>]*style="--scene-length: 2.5"[\s\S]*data-scene-sticky[\s\S]*data-screen="05-layers"/,
    );
  });

  it('HTML 照旧是静态帧：四行，第一行亮，其余三行是 .dim', () => {
    const window = new Window();
    window.document.body.innerHTML = html;
    const rows = [...window.document.querySelectorAll('[data-layer-row]')];

    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.classList.contains('dim'))).toEqual([
      false,
      true,
      true,
      true,
    ]);
    expect(rows.every((row) => !row.hasAttribute('style'))).toBe(true);
  });

  it('动效模式：场景建好，没出错', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
  });
});

describe('四行依次亮起', () => {
  it('进度 0 就是静态帧的亮暗：第一行 1，其余 0', async () => {
    const page = await open();
    page.scrub(0);

    expect(page.lights()).toEqual(['1', '0', '0', '0']);
  });

  it('每一行亮多少照 layers-motion.ts 写进 --row-light', async () => {
    const page = await open();

    for (const progress of [0.1, 0.24, 0.25, 0.26, 0.375, 0.5, 0.74, 0.9, 1]) {
      page.scrub(progress);
      expect(page.lights(), `进度 ${progress}`).toEqual(
        page.rows.map((_, index) => String(rowLight(progress, index))),
      );
    }
  });

  it('进度 1：最后一行（结论）亮', async () => {
    const page = await open();
    page.scrub(1);

    expect(page.lights()).toEqual(['0', '0', '0', '1']);
  });

  it('往回滚原样倒回去', async () => {
    const page = await open();
    page.scrub(0.4);
    const at = page.lights();
    page.scrub(1);
    page.scrub(0);
    page.scrub(0.4);

    expect(page.lights()).toEqual(at);
    page.scrub(0);
    expect(page.lights()).toEqual(['1', '0', '0', '0']);
  });

  it('只改亮暗：行的文字、类名、顺序都不动', async () => {
    const page = await open();
    const before = page.rows.map((row) => [row.className, row.textContent]);
    page.scrub(0.6);

    expect(page.rows.map((row) => [row.className, row.textContent])).toEqual(
      before,
    );
  });
});

describe('退回静态帧', () => {
  it('环境变了（比如开了「减少动态效果」）：每一行原样放回去，和渲染出来的一样', async () => {
    const page = await open();
    page.scrub(0.6);
    await page.switchTo('static');

    expect(page.sticky.innerHTML).toBe(page.stillSticky);
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(false);
  });

  it('画面不全（行数不对）：报错，整页退回静态帧', async () => {
    const window = new Window();
    const document = window.document as unknown as Document;
    document.body.innerHTML = html;
    document.querySelector('[data-layer-row]')!.remove();
    const report = vi.fn();
    const runtime = createSceneRuntime({
      root: document.documentElement,
      scenes: [...document.querySelectorAll<HTMLElement>(SCENE_SELECTOR)],
      loaders: new Map([['05-layers', async () => ({ default: layersScene })]]),
      readMode: () => 'motion',
      watchMode: () => {},
      loadGsap: async () => ({ gsap, ScrollTrigger }),
      report,
    });
    await runtime.apply();

    expect(report).toHaveBeenCalledOnce();
    expect(String(report.mock.calls[0]![0])).toContain('第 5 屏');
    expect(document.documentElement.getAttribute('data-scene-mode')).toBe(
      'static',
    );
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
    expect(toggles[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(toggles[0]!.tabIndex).toBe(-1);
    expect(dot.hidden).toBe(true);
  });

  it('退回静态帧：开关拿掉，圆点放回来', async () => {
    const page = await open();

    await page.switchTo('static');

    expect(page.sticky.querySelector('button.sound-toggle')).toBeNull();
    expect(page.sticky.innerHTML).toBe(page.stillSticky);
  });
});
