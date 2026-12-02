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
import type { SceneLayout, SceneMode } from '../scenes/mode';
import {
  createSceneRuntime,
  SCENE_READY_ATTRIBUTE,
  SCENE_SELECTOR,
  STICKY_SELECTOR,
} from '../scenes/runtime';
import { fakeClockEnvironment } from '../scenes/test-helpers';
import {
  DECK_CREATORS,
  DECK_PHONE_PLACES,
  DECK_PLACES,
  DECK_STEP,
  DECK_TIMING,
  deckPhoneTagBox,
} from './creators-deck';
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

/** 手机上整页一个的角落部件（暂停键要的那几样） */
const PHONE_CORNERS =
  '<div data-phone-corners data-tone="ink"><span data-phone-dot></span><div data-phone-keys></div></div>';

async function open({ layout = 'desktop' }: { layout?: SceneLayout } = {}) {
  const phone = layout === 'phone';
  const window = phone
    ? new Window({ width: 390, height: 844 })
    : new Window({ width: 1440, height: 900 });
  // 假浏览器不下载图：当它们都还没下载完，测试用 load() 说哪位的图到了
  Object.defineProperty(window.HTMLImageElement.prototype, 'complete', {
    get: () => false,
  });
  const document = window.document as unknown as Document;
  document.body.innerHTML = phone ? html + PHONE_CORNERS : html;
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
    readLayout: () => layout,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap,
    clockEnvironment: fake.environment,
    report,
  });
  await runtime.apply();

  const deck = sticky.querySelector<HTMLElement>(
    phone ? '[data-phone-deck]' : '[data-deck]',
  )!;
  const card = (creator: number) =>
    deck.querySelector<HTMLElement>(`[data-deck-card="${creator}"]`)!;
  /** 某位达人平时的内容那张图到了（进场前要等的就是它） */
  const load = async (creator: number) => {
    card(creator)
      .querySelector('[data-deck-shot="daily"] img')!
      .dispatchEvent(new window.Event('load') as unknown as Event);
    await settle();
  };
  /** 卡片里的某个画面（放进来了才有） */
  const shot = (creator: number, kind: 'daily' | 'work') =>
    card(creator).querySelector<HTMLElement>(`[data-deck-shot="${kind}"]`);
  let clockTime = 0;

  return {
    window,
    document,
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
    shot,
    /** @meili.mornings 带货作品的视频（她走到位置 2 才放进来） */
    video: () => card(1).querySelector<HTMLVideoElement>('video'),
    /**
     * 整个进了视口，钟开始走（后四位的卡片、@slowpour.sunday 平时的内容这时放进来）；
     * 默认马上说这几张平时的内容都到了，再推到这一屏自己的时间 time（每帧 10 毫秒，开始后的第一帧不算时间）
     */
    async start(time: number, { loadWaiting = true } = {}) {
      fake.showRatio(1);
      fake.advance(10, 10);
      if (loadWaiting) {
        for (const creator of [0, 4, 5, 6, 7]) await load(creator);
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
    // 桌面那一份卡片里的（手机那一份另算，P-02）
    expect(page.deck.querySelectorAll('img')).toHaveLength(4);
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
    expect(page.words(1)).toEqual([
      '@meili.mornings',
      '收作品',
      '已交稿',
      'ok',
    ]);
    expect(page.words(2)).toEqual(['@kenji.runs', '跟进确认', '已确认', 'ok']);
    expect(page.words(3)).toEqual([
      '@campfire.amps',
      '发邀约',
      '待确认',
      'wait',
    ]);
    expect(page.words(4)).toEqual([
      '@chargedmiles.co',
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
      '已交稿',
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

  it('退回静态帧：放进来的四张和放进卡片的另一个画面拿掉，样式、字、说明原样放回', async () => {
    const page = await open();
    await page.start(restingAt(2) - 300);
    await page.toStatic();

    expect(page.sticky.innerHTML).toBe(page.stillSticky);
    expect(page.deck.getAttribute('aria-label')).toBe(
      CREATORS_DECK_STILL_LABEL,
    );
  });
});

describe('每位达人两个画面（#78）', () => {
  /** 卡片里露着的是哪个画面：没有往上、往下错开的那个 */
  const showing = (page: Awaited<ReturnType<typeof open>>, creator: number) =>
    (['daily', 'work'] as const).filter((kind) => {
      const element = page.shot(creator, kind);
      return element !== null && !/translateY/.test(element.style.transform);
    });
  /** 卡片停在哪个位置（照 transform 里的 x 找） */
  const placeOf = (page: Awaited<ReturnType<typeof open>>, creator: number) => {
    const x = Number(
      /translate\((-?[\d.]+)px/.exec(page.card(creator).style.transform)?.[1],
    );
    return DECK_PLACES.findIndex((place) => place.x === x);
  };

  it('静态帧和开始走之前：每张卡片只有露着的那个画面，另一个在卡片自己的 <template> 里，不在页面上；没有视频', async () => {
    const page = await open();

    for (let creator = 0; creator < 4; creator += 1) {
      const card = page.card(creator);
      expect(card.querySelectorAll('[data-deck-shot]')).toHaveLength(1);
      expect(card.querySelector('template[data-deck-later]')).not.toBeNull();
    }
    expect(showing(page, 0)).toEqual(['work']);
    for (const creator of [1, 2, 3]) {
      expect(showing(page, creator)).toEqual(['daily']);
    }
    expect(page.sticky.querySelector('video')).toBeNull();
  });

  it('开始走的时候预取：@meili.mornings 在位置 2，带货作品（视频）放进来开始加载；@slowpour.sunday 平时的内容放进来；别人的带货作品还不放', async () => {
    const page = await open();
    const load = vi.spyOn(page.window.HTMLMediaElement.prototype, 'load');
    await page.start(10, { loadWaiting: false });

    const video = page.video()!;
    expect(video).not.toBeNull();
    expect(video.preload).toBe('auto');
    expect(load).toHaveBeenCalledTimes(1);
    expect(page.shot(1, 'work')!.querySelector('img')!.loading).toBe('eager');
    expect(page.shot(0, 'daily')!.querySelector('img')!.loading).toBe('eager');
    for (const creator of [2, 3, 4, 5, 6, 7]) {
      expect(page.shot(creator, 'work'), `第 ${creator} 位`).toBeNull();
    }
  });

  it('走到位置 2 时才预取带货作品：@kenji.runs 在第一步开始往位置 2 走的那一刻', async () => {
    const page = await open();
    await page.start(first + 2 * gap - 20);
    expect(page.shot(2, 'work')).toBeNull();

    page.advanceTo(first + 2 * gap + 20);
    expect(page.shot(2, 'work')!.querySelector('img')!.loading).toBe('eager');
    expect(showing(page, 2)).toEqual(['daily']);
  });

  it('任何一步停下来，位置 0、1、2 上露着的都是平时的内容，位置 3 上露着带货作品', async () => {
    const page = await open();
    await page.start(10);
    for (let step = 0; step < 9; step += 1) {
      page.advanceTo(restingAt(step));
      const seen = new Set<number>();
      for (let creator = 0; creator < 8; creator += 1) {
        if (page.card(creator).style.opacity === '0') continue;
        const place = placeOf(page, creator);
        seen.add(place);
        expect(
          showing(page, creator),
          `第 ${step + 1} 步，位置 ${place}`,
        ).toEqual([place === 3 ? 'work' : 'daily']);
      }
      expect([...seen].sort()).toEqual([0, 1, 2, 3]);
    }
  });

  it('走到「收作品」：字换成「已交稿」和画面往上滑是同一刻', async () => {
    const page = await open();
    // 第一步里 @meili.mornings 从位置 2 走到 3（晚 240ms 开始），移动到 38% 时换
    const swap = first + gap + DECK_TIMING.swapAt * move;
    await page.start(swap - 20);
    expect(page.shot(1, 'work')!.style.transform).toBe('translateY(100%)');
    expect(page.words(1)[2]).toBe('已确认');

    page.advanceTo(swap + 100);
    expect(page.shot(1, 'daily')!.style.transform).toMatch(/^translateY\(-/);
    expect(page.shot(1, 'work')!.style.transform).toMatch(
      /^translateY\([\d.]+%\)$/,
    );
    page.advanceTo(swap + DECK_TIMING.swapAfter + 20);
    expect(page.words(1)[2]).toBe('已交稿');
    page.advanceTo(swap + 500);
    expect(showing(page, 1)).toEqual(['work']);
  });
});

describe('@meili.mornings 的护肤视频（#78）', () => {
  // 第一步里她从位置 2 走到 3：滑上来的那一刻
  const slideAt = first + gap + DECK_TIMING.swapAt * move;

  async function watch() {
    const page = await open();
    const proto = page.window.HTMLMediaElement.prototype;
    const plays: number[] = [];
    const play = vi.spyOn(proto, 'play').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      plays.push(this.currentTime);
      return Promise.resolve();
    });
    const pause = vi.spyOn(proto, 'pause');
    return { page, play, pause, plays };
  }

  it('只在滑上来的那一刻从头播；前三步不播；静音', async () => {
    const { page, play, plays } = await watch();
    await page.start(slideAt - 30);
    const video = page.video()!;
    expect(play).not.toHaveBeenCalled();
    expect(video.muted).toBe(true);

    video.currentTime = 4;
    page.advanceTo(slideAt + 30);
    expect(plays).toEqual([0]);
    // 真的放起来以后视频才不透明，盖住封面图
    expect(video.dataset.playing).toBeUndefined();
    video.dispatchEvent(new page.window.Event('playing') as unknown as Event);
    expect(video.dataset.playing).toBe('');
  });

  it('按暂停：视频停在当前画面；再按从停下的地方接着播', async () => {
    const { page, plays, pause } = await watch();
    await page.start(slideAt + 1000);
    const video = page.video()!;
    video.currentTime = 2.5;
    const button =
      page.sticky.querySelector<HTMLButtonElement>('button.pause-key')!;

    button.click();
    expect(pause).toHaveBeenCalled();
    expect(video.currentTime).toBe(2.5);
    button.click();
    expect(plays).toEqual([0, 2.5]);
  });

  it('滚走了、页面看不见：视频也停；回来接着播', async () => {
    const { page, plays, pause } = await watch();
    await page.start(slideAt + 1000);
    page.video()!.currentTime = 1.5;

    page.fake.showRatio(0);
    expect(pause).toHaveBeenCalledTimes(1);
    page.fake.showRatio(1);
    expect(plays).toEqual([0, 1.5]);

    page.fake.setPageVisible(false);
    expect(pause).toHaveBeenCalledTimes(2);
    page.fake.setPageVisible(true);
    expect(plays).toEqual([0, 1.5, 1.5]);
  });

  it('离开屏幕以后停下、回到开头，下一次滑上来之前看到的是封面图', async () => {
    const { page, pause } = await watch();
    await page.start(slideAt + 1000);
    const video = page.video()!;
    video.dispatchEvent(new page.window.Event('playing') as unknown as Event);
    video.currentTime = 3;

    // 第二步她从位置 3 往右离开，走完就放回平时的内容
    page.advanceTo(first + DECK_STEP + move + 30);
    expect(pause).toHaveBeenCalled();
    expect(video.currentTime).toBe(0);
    expect(video.dataset.playing).toBeUndefined();
  });

  it('退回静态帧：视频停下，拿掉', async () => {
    const { page, pause } = await watch();
    await page.start(slideAt + 1000);
    const video = page.video()!;

    await page.toStatic();
    expect(pause).toHaveBeenCalled();
    expect(video.isConnected).toBe(false);
    expect(page.sticky.querySelector('video')).toBeNull();
  });
});

describe('手机（P-02）：同一个场景，换手机那一份卡片和四个位置', () => {
  it('用的是手机那一份卡片，桌面那一份不动；暂停键在整页一个的圆点旁边', async () => {
    const page = await open({ layout: 'phone' });

    expect(page.report).not.toHaveBeenCalled();
    expect(page.deck.getAttribute('aria-label')).toBe(CREATORS_DECK_LIVE_LABEL);
    expect(
      page.sticky.querySelector('[data-deck]')!.getAttribute('aria-label'),
    ).toBe(CREATORS_DECK_STILL_LABEL);
    expect(
      page.document
        .querySelector('[data-phone-keys] .pause-key')!
        .getAttribute('aria-label'),
    ).toBe(PRODUCTS_PAUSE_LABEL);
  });

  it('走一步以后每位都在手机上的下一个位置：位置、宽、字号照 DECK_PHONE_PLACES，「步骤加状态」那一行的字号跟着变', async () => {
    const page = await open({ layout: 'phone' });
    await page.start(restingAt(0));

    // 开场在位置 0、1、2 的三位往前走了一格；位置 3 的离开，新的一位进到位置 0
    for (const [creator, place] of [
      [3, 1],
      [2, 2],
      [1, 3],
    ] as const) {
      const card = page.card(creator);
      const expected = DECK_PHONE_PLACES[place]!;
      expect(card.style.width, `第 ${creator} 位`).toBe(`${expected.w}px`);
      expect(card.style.transform).toBe(
        `translate(${expected.x}px,${expected.y}px) rotate(${expected.turn}deg)`,
      );
      const tag = deckPhoneTagBox(place);
      expect(
        card.querySelector<HTMLElement>('[data-deck-handle]')!.style.fontSize,
      ).toBe(`${tag.fontSize}px`);
      expect(
        card.querySelector<HTMLElement>('[data-deck-row]')!.style.fontSize,
      ).toBe(`${expected.stepFs}px`);
      expect(page.words(creator)[1]).toBe(DECK_PLACES[place]!.step);
    }
  });

  it('退回静态帧：手机那一份卡片原样放回，暂停键拿掉', async () => {
    const page = await open({ layout: 'phone' });
    await page.start(restingAt(1));

    await page.toStatic();

    const still = page.document.createElement('div');
    still.innerHTML = page.stillSticky;
    const now = page.document.createElement('div');
    now.innerHTML = page.sticky.innerHTML;
    expect(now.isEqualNode(still)).toBe(true);
    expect(page.document.querySelectorAll('.pause-key')).toHaveLength(0);
  });
});
