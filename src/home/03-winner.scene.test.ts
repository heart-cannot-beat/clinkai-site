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
import winnerScene from './03-winner.scene';
import WinnerScene from './WinnerScene.astro';

// 第 3 屏的场景模块（M-04）接到骨架的运行时上：真的 WinnerScene（两拍）、真的 GSAP 内核，
// ScrollTrigger 换成假的（和 src/scenes/runtime.test.ts 一样），测试自己把时间线拨到某个进度代替滚动。
// 按进度算出来的样子在 winner-motion.test.ts；这里看页面上改得对不对、两处静态帧是不是一字不差、能不能原样倒回去。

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
  html = await container.renderToString(WinnerScene);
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
  const first = sticky.querySelector<HTMLElement>('[data-screen="03-winner"]')!;
  const second = sticky.querySelector<HTMLElement>(
    '[data-screen="03b-next-round"]',
  )!;
  const still = document.body.innerHTML;
  const stillFirst = first.innerHTML;
  const stillSecond = second.innerHTML;
  let mode: SceneMode = 'motion';
  let notify = () => {};
  const report = vi.fn();
  const runtime = createSceneRuntime({
    root: document.documentElement,
    scenes,
    loaders: new Map([['03-winner', async () => ({ default: winnerScene })]]),
    readMode: () => mode,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap: async () => ({ gsap, ScrollTrigger }),
    report,
  });
  await runtime.apply();

  const $ = (root: ParentNode, selector: string) =>
    root.querySelector<HTMLElement>(selector)!;
  return {
    scene: scenes[0]!,
    sticky,
    first,
    second,
    still,
    stillFirst,
    stillSecond,
    report,
    $,
    card: $(first, '[data-winner-card]'),
    wall: $(first, '[data-gray-wall]'),
    winnerTile: $(first, '[data-winner-tile]'),
    nextCard: $(second, '[data-next-card]'),
    tiles: [...$(second, '[data-next-tiles]').children] as HTMLElement[],
    scrub(progress: number) {
      timelines[0]!.progress(progress);
    },
    /** 第 1 拍的计数块：小节名、数字、两行说明 */
    counter() {
      const block = $(first, '.counter-block');
      return [
        $(block, 'h2').textContent,
        $(block, '[data-counter-value]').textContent?.trim(),
        ...[...block.querySelectorAll('[data-counter-line]')].map(
          (line) => line.textContent,
        ),
      ];
    },
    async switchTo(next: SceneMode) {
      mode = next;
      notify();
      await settle();
    },
  };
}

const hidden = (element: HTMLElement) => element.style.visibility === 'hidden';

describe('第 3 屏接到运行时上', () => {
  it('两拍在同一个场景里，名字叫 03-winner，外层 5 个屏高；两拍都在固定层里，第 1 拍在前', () => {
    expect(html).toMatch(
      /data-scene="03-winner"[^>]*style="--scene-length: 5"[\s\S]*data-scene-sticky[\s\S]*data-screen="03-winner"[\s\S]*data-screen="03b-next-round"/,
    );
  });

  it('第 1 拍的画布在动效模式下不裁边（灰墙要放大盖满屏幕），灰墙在 WallCover 里', () => {
    expect(html).toMatch(/<section[^>]*data-screen="03-winner"[^>]*data-bleed/);
    expect(html).toMatch(
      /class="wall-cover[^"]*"[^>]*>\s*<div[^>]*data-gray-wall/,
    );
  });

  it('墙里胜出的那一张只在动效里出现：静态的灰墙里没有它，它记着进度 0 时计数块的写法', () => {
    const tile = /<div[^>]*data-winner-tile[^>]*>/.exec(html)?.[0] ?? '';

    expect(tile).toContain('aria-hidden="true"');
    expect(tile).toContain('data-wall-counter=');
    expect(html.match(/left: 1162px; top: 545px; width: 316px/g)).toHaveLength(
      1,
    );
  });

  it('动效模式：场景建好，没出错', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
  });

  it('进度 0：和第 2 屏落定时一样，彩色的墙、胜出的那一张在原位，计数 40 个版本；大卡片和第 2 拍都还没出现', async () => {
    const page = await open();
    page.scrub(0);

    expect(page.wall.style.filter).toBe('none');
    expect(hidden(page.winnerTile)).toBe(false);
    expect(hidden(page.card)).toBe(true);
    expect(hidden(page.nextCard)).toBe(true);
    expect(page.tiles.every(hidden)).toBe(true);
    expect(page.counter()).toEqual([
      '03 / 广告投放 · 出素材',
      '40',
      '个版本，同一个创意',
      '7 种语言 · 4 种尺寸 · 示例',
    ]);
    // 两位数：右边两行在 214px（CounterBlock 的 --digits）
    expect(
      page.$(page.first, '.counter-block').style.getPropertyValue('--digits'),
    ).toBe('2');
  });

  it('抽出来的途中：胜出的那一张离开原位，卡片在路上，字和耳机盒跟着变', async () => {
    const page = await open();
    page.scrub(0.3);

    expect(hidden(page.winnerTile)).toBe(true);
    expect(hidden(page.card)).toBe(false);
    expect(page.card.style.transform).toMatch(/rotate\([\d.]+deg\)/);
    expect(page.card.style.width).not.toBe('1210px');
    expect(
      page.$(page.card, '[data-card-part="mute"]').style.transform,
    ).toMatch(/scale\(0\.\d+\)/);
    expect(Number(page.counter()[1])).toBeGreaterThan(1);
    expect(Number(page.counter()[1])).toBeLessThan(40);
    expect(page.counter()[0]).toBe('03 / 广告投放 · 测试');
  });

  it('进度 0.45（第 1 拍结束）：除了声音开关，第 1 拍和静态帧一字不差，只多了藏起来的那张横幅；第 2 拍还藏着', async () => {
    const page = await open();
    page.scrub(0.3);
    page.scrub(0.45);

    page.winnerTile.removeAttribute('style');
    expect(withoutSoundToggle(page.first)).toBe(page.stillFirst);
    expect(hidden(page.nextCard)).toBe(true);
    expect(page.tiles.every(hidden)).toBe(true);
  });

  it('进度 1（第 2 拍结束）：除了声音开关，第 2 拍和静态帧一字不差；墙和大卡片走了，计数 8 个新版本', async () => {
    const page = await open();
    page.scrub(0.8);
    page.scrub(1);

    expect(withoutSoundToggle(page.second)).toBe(page.stillSecond);
    expect(hidden(page.wall)).toBe(true);
    expect(hidden(page.card)).toBe(true);
    expect(page.counter()).toEqual([
      '03 / 广告投放 · 下一轮',
      '8',
      '个新版本，从赢的那一张长出来',
      '每一轮的结果，都喂给下一轮',
    ]);
  });

  it('往回滚能原样倒回去：滚到底再回到同一个进度，画面和第一次一样，计数和文字跟着回去', async () => {
    const page = await open();
    const snapshot = () => page.sticky.innerHTML;

    for (const p of [0, 0.3, 0.45, 0.56, 0.75]) {
      page.scrub(p);
      const forward = snapshot();
      page.scrub(1);
      page.scrub(0.6);
      page.scrub(0.2);
      page.scrub(p);

      expect(snapshot(), `进度 ${p}`).toBe(forward);
    }
  });

  it('环境变了退回静态帧（比如开了「减少动态效果」）：HTML 和静态帧一字不差', async () => {
    const page = await open();
    page.scrub(0.56);

    await page.switchTo('static');

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.ownerDocument.body.innerHTML).toBe(page.still);
  });
});

describe('声音开关（M-10）', () => {
  it('只有一个开关，接在第 2 拍的圆点上（第 2 拍整层叠在上面，第 1 拍的角落点不到）；第 1 拍的圆点藏起来，只画一个点', async () => {
    const page = await open();
    const toggles = page.sticky.querySelectorAll<HTMLElement>(
      'button.sound-toggle',
    );
    const firstDot = page.first.querySelector<HTMLElement>('[data-sound-dot]')!;
    const secondDot =
      page.second.querySelector<HTMLElement>('[data-sound-dot]')!;

    expect(toggles).toHaveLength(1);
    expect(secondDot.nextElementSibling).toBe(toggles[0]);
    expect(secondDot.hidden).toBe(true);
    expect(firstDot.hidden).toBe(true);
    expect(toggles[0]!.getAttribute('aria-label')).toBe(SOUND_TOGGLE_LABEL);
    expect(toggles[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(toggles[0]!.tabIndex).toBe(-1);
  });
});
