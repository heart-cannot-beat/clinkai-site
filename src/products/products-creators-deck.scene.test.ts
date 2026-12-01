// 产品页第 3 屏的场景模块（#56）接到骨架的运行时上：真的 ProductsCreatorsScreen，
// 钟、视口、页面可见换成假的（fakeClockEnvironment），测试自己推时间、自己说哪张图到了。
// 每一帧什么样和小样比对在 creators-deck.test.ts；这里看页面上改得对不对、能不能原样改回去。
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  CREATORS_DECK_LIVE_LABEL,
  CREATORS_DECK_STILL_LABEL,
  PRODUCTS_PAUSE_LABEL,
  PRODUCTS_RESUME_LABEL,
} from '../data/products';
import type { SceneMode } from '../scenes/mode';
import {
  createSceneRuntime,
  SCENE_READY_ATTRIBUTE,
  SCENE_SELECTOR,
  STICKY_SELECTOR,
} from '../scenes/runtime';
import { fakeClockEnvironment } from '../scenes/test-helpers';
import { DECK_CREATORS, DECK_STEP, DECK_TIMING } from './creators-deck';
import deckScene from './products-creators-deck.scene';
import ProductsCreatorsScreen from './ProductsCreatorsScreen.astro';

const { first, gap, move } = DECK_TIMING;
const restingAt = (step: number) =>
  first + step * DECK_STEP + gap * 4 + move + 50;

let html = '';

beforeAll(async () => {
  const container = await AstroContainer.create();
  html = await container.renderToString(ProductsCreatorsScreen);
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function open() {
  const window = new Window({ width: 1440, height: 900 });
  // 假浏览器不下载图：当它们都还没下载完，测试用 load() 说哪位的图到了
  Object.defineProperty(window.HTMLImageElement.prototype, 'complete', {
    get: () => false,
  });
  const document = window.document as unknown as Document;
  document.body.innerHTML = html;
  const scene = document.querySelector<HTMLElement>(SCENE_SELECTOR)!;
  const sticky = document.querySelector<HTMLElement>(STICKY_SELECTOR)!;
  const stillSticky = sticky.innerHTML;
  const fake = fakeClockEnvironment();
  let mode: SceneMode = 'motion';
  let notify = () => {};
  const loadGsap = vi.fn();
  const report = vi.fn();
  const runtime = createSceneRuntime({
    root: document.documentElement,
    scenes: [scene],
    loaders: new Map([
      ['products-creators-deck', async () => ({ default: deckScene })],
    ]),
    readMode: () => mode,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap,
    clockEnvironment: fake.environment,
    report,
  });
  await runtime.apply();

  const deck = sticky.querySelector<HTMLElement>('[data-deck]')!;
  const card = (creator: number) =>
    deck.querySelector<HTMLElement>(`[data-deck-card="${creator}"]`)!;
  const load = async (creator: number) => {
    card(creator)
      .querySelector('img')!
      .dispatchEvent(new window.Event('load') as unknown as Event);
    await settle();
  };
  let clockTime = 0;

  return {
    window,
    scene,
    sticky,
    stillSticky,
    deck,
    fake,
    loadGsap,
    report,
    card,
    /** 卡片上写的账号名、步骤、状态 */
    words: (creator: number) => [
      card(creator).querySelector('[data-deck-handle]')!.textContent?.trim(),
      card(creator).querySelector('[data-deck-step]')!.textContent,
      card(creator).querySelector('[data-status-text]')!.textContent?.trim(),
      /status-tag (\w+)/.exec(
        card(creator).querySelector('.status-tag')!.className,
      )?.[1],
    ],
    /** 某位达人的图到了 */
    load,
    /**
     * 整个进了视口，钟开始走（后四位的卡片这时放进来）；默认马上说后四位的图都到了，
     * 再推到这一屏自己的时间 time（每帧 10 毫秒，开始后的第一帧不算时间）
     */
    async start(time: number, { loadWaiting = true } = {}) {
      fake.showRatio(1);
      fake.advance(10, 10);
      if (loadWaiting) {
        for (let creator = 4; creator < 8; creator += 1) await load(creator);
      }
      fake.advance(time, 10);
      clockTime = time;
    },
    advanceTo(time: number) {
      fake.advance(Math.max(0, time - clockTime), 10);
      clockTime = time;
    },
    async toStatic() {
      mode = 'static';
      notify();
      await settle();
    },
  };
}

describe('第 3 屏接到骨架上', () => {
  it('不加载 GSAP；说明换成动效版那一句；按钮位是空的，暂停键在左下角圆点右边（#70）；后四位的卡片开始走时才放进来，藏在左边屏幕外', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.loadGsap).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
    expect(page.deck.getAttribute('aria-label')).toBe(CREATORS_DECK_LIVE_LABEL);
    expect(page.deck.querySelectorAll('[data-deck-card]')).toHaveLength(4);
    await page.start(10, { loadWaiting: false });
    expect(page.deck.querySelectorAll('[data-deck-card]')).toHaveLength(8);
    expect(
      page.sticky.querySelectorAll('[data-screen-controls] button'),
    ).toHaveLength(0);
    const pause =
      page.sticky.querySelector<HTMLButtonElement>('button.pause-key')!;
    expect(pause.getAttribute('aria-label')).toBe(PRODUCTS_PAUSE_LABEL);
    expect(pause.previousElementSibling?.hasAttribute('data-sound-dot')).toBe(
      true,
    );
    // 后四位藏在左边屏幕外
    for (let creator = 4; creator < 8; creator += 1) {
      expect(page.card(creator).style.opacity).toBe('0');
    }
  });

  it('后四位的图：开始走之前不在页面上（不下载）；开始走的时候放进来，改成立即加载（预取）', async () => {
    const page = await open();
    expect(page.sticky.querySelectorAll('img')).toHaveLength(4);
    await page.start(10, { loadWaiting: false });
    const images = [4, 5, 6, 7].map((creator) =>
      page.card(creator).querySelector('img')!,
    );
    expect(images.map((image) => image.loading)).toEqual([
      'eager',
      'eager',
      'eager',
      'eager',
    ]);
  });

  it('约 1.8 秒后走第一步；停下来时步骤和状态的字跟着位置换', async () => {
    const page = await open();
    await page.start(first - 50);
    expect(page.card(0).style.transform).toBe(
      'translate(876px,-30px) rotate(0deg)',
    );

    page.advanceTo(restingAt(0));
    expect(page.card(0).style.opacity).toBe('0');
    expect(page.words(1)).toEqual(['@kenji.runs', '收作品', '已确认', 'ok']);
    expect(page.words(2)).toEqual([
      '@noor.on.the.go',
      '跟进确认',
      '已确认',
      'ok',
    ]);
    expect(page.words(3)).toEqual(['@trailvolt', '发邀约', '待确认', 'wait']);
    expect(page.words(4)).toEqual([
      '@milesandroutes',
      '找达人',
      '未知',
      'unknown',
    ]);
    expect(page.card(4).style.opacity).toBe('');
    expect(page.card(4).style.transform).toBe(
      'translate(28px,298px) rotate(-3deg)',
    );
  });

  it('八位轮流：走完八位，第一位再从左边进来；走满八步回到开场的样子', async () => {
    const page = await open();
    await page.start(restingAt(4));
    expect(page.card(0).style.transform).toBe(
      'translate(28px,298px) rotate(-3deg)',
    );
    expect(page.words(0)).toEqual([
      DECK_CREATORS[0]!.handle,
      '找达人',
      '未知',
      'unknown',
    ]);

    page.advanceTo(restingAt(7));
    expect(page.card(0).style.transform).toBe(
      'translate(876px,-30px) rotate(0deg)',
    );
    expect(page.words(0)).toEqual([
      DECK_CREATORS[0]!.handle,
      '收作品',
      '已确认',
      'ok',
    ]);
  });

  it('轮到谁进场而他的图还没到：这一步位置 0 空着', async () => {
    const page = await open();
    await page.start(restingAt(0), { loadWaiting: false });
    expect(page.card(4).style.opacity).toBe('0');
    await page.load(4);
    page.advanceTo(restingAt(1));
    expect(page.card(4).style.transform).toBe(
      'translate(28px,298px) rotate(-3deg)',
    );
  });

  it('暂停：画面停在当前这一帧，推近也停住；再按接着走', async () => {
    const page = await open();
    await page.start(first + 500);
    const pause =
      page.sticky.querySelector<HTMLButtonElement>('button.pause-key')!;
    pause.click();
    expect(pause.getAttribute('aria-label')).toBe(PRODUCTS_RESUME_LABEL);
    const frozen = page.deck.innerHTML;
    page.fake.advance(8000, 10);
    expect(page.deck.innerHTML).toBe(frozen);

    pause.click();
    expect(pause.getAttribute('aria-label')).toBe(PRODUCTS_PAUSE_LABEL);
    page.fake.advance(200, 10);
    expect(page.deck.innerHTML).not.toBe(frozen);
  });

  it('滚走了停住，回来从停住的地方接着走', async () => {
    const page = await open();
    await page.start(first + 300);
    const frozen = page.deck.innerHTML;
    page.fake.showRatio(0);
    page.fake.advance(10000, 10);
    expect(page.deck.innerHTML).toBe(frozen);
  });

  it('退回静态帧：放进来的四张拿掉，样式、字、说明原样放回', async () => {
    const page = await open();
    await page.start(restingAt(2) - 300);
    await page.toStatic();

    expect(page.sticky.innerHTML).toBe(page.stillSticky);
    expect(page.deck.getAttribute('aria-label')).toBe(
      CREATORS_DECK_STILL_LABEL,
    );
  });
});
