// 产品页第 2 屏的场景模块（#56）接到骨架的运行时上：真的 ProductsAdsScreen，
// 钟、视口、页面可见换成假的（fakeClockEnvironment），测试自己推时间、自己按、拖、点。
// 转到哪、哪个亮着和小样比对在 ads-ring-motion.test.ts；这里看页面上改得对不对、能不能原样改回去。
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ADS_NEXT_LABEL,
  ADS_PREVIOUS_LABEL,
  ADS_RING_LIVE_LABEL,
  ADS_RING_PHONE_LABEL,
  ADS_RING_STILL_LABEL,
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
import { RING_PHONE, RING_PRODUCTS } from './ads-ring';
import { RING_DRAG_STEP, RING_TIMING } from './ads-ring-motion';
import adsScene from './products-ads.scene';
import ProductsAdsScreen from './ProductsAdsScreen.astro';

const { first, move, rest } = RING_TIMING;
const PERIOD = move + rest;
const HALFMILE = RING_PRODUCTS.findIndex((p) => p.brand === 'Halfmile');
const ACME = RING_PRODUCTS.findIndex((p) => p.brand === 'Acme Charge');
const NIBBL = RING_PRODUCTS.findIndex((p) => p.brand === 'Nibbl');

let html = '';

beforeAll(async () => {
  const container = await AstroContainer.create();
  html = await container.renderToString(ProductsAdsScreen);
});

/** 手机上整页一个的角落部件（PhoneCorners.astro 里暂停键要的那几样） */
const PHONE_CORNERS =
  '<div data-phone-corners data-tone="ink"><span data-phone-dot></span><div data-phone-keys></div></div>';

async function open({ layout = 'desktop' }: { layout?: SceneLayout } = {}) {
  const phone = layout === 'phone';
  const window = phone
    ? new Window({ width: 390, height: 844 })
    : new Window({ width: 1440, height: 900 });
  // 暂停时用手转，场景模块自己要动画帧：换成测试手动推的
  const frames = new Map<number, (now: number) => void>();
  let frameId = 0;
  let frameNow = 0;
  Object.assign(window, {
    requestAnimationFrame(callback: (now: number) => void) {
      frameId += 1;
      frames.set(frameId, callback);
      return frameId;
    },
    cancelAnimationFrame(id: number) {
      frames.delete(id);
    },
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
    loaders: new Map([['products-ads', async () => ({ default: adsScene })]]),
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

  const ring = sticky.querySelector<HTMLElement>(
    phone ? '[data-phone-ring]' : '[data-ring]',
  )!;
  const middleX = phone ? '195.0' : '720.0';
  const stacks = [...ring.querySelectorAll<HTMLElement>('[data-ring-stack]')];
  const backStacks = stacks.slice(0, 7);
  const frontStacks = stacks.slice(7);
  let clockTime = 0;

  const pointer = (
    type: string,
    target: object,
    x: number,
    y: number,
    timeStamp = 0,
  ) => {
    const event = new window.PointerEvent(type, {
      bubbles: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      button: 0,
    });
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    (target as EventTarget).dispatchEvent(event as unknown as Event);
  };

  return {
    window,
    scene,
    sticky,
    stillSticky,
    ring,
    backStacks,
    frontStacks,
    fake,
    loadGsap,
    report,
    /** 正中间（桌面 x = 720，手机 x = 195）的是哪个产品 */
    middle: () =>
      frontStacks.findIndex((stack) =>
        stack.style.transform.startsWith(`translate(${middleX}px`),
      ),
    document,
    /** 按名称找按钮：有字的按字，暂停键（#70）按 aria-label */
    button: (label: string) =>
      [...sticky.querySelectorAll<HTMLButtonElement>('button')].find(
        (button) =>
          (button.getAttribute('aria-label') ?? button.textContent) === label,
      ),
    /** 整个进了视口，钟开始走，推到这一屏自己的时间 time（每帧 10 毫秒） */
    start(time: number) {
      fake.showRatio(1);
      fake.advance(10, 10);
      fake.advance(time, 10);
      clockTime = time;
    },
    advanceTo(time: number) {
      fake.advance(Math.max(0, time - clockTime), 10);
      clockTime = time;
    },
    /** 钟没在走时，场景模块自己要的动画帧：推 ms 毫秒 */
    handFrames(ms: number) {
      for (let left = ms; left > 0; left -= 10) {
        frameNow += 10;
        const pending = [...frames.values()];
        frames.clear();
        for (const callback of pending) callback(frameNow);
      }
    },
    pointer,
    async toStatic() {
      mode = 'static';
      notify();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

describe('第 2 屏接到骨架上', () => {
  it('不加载 GSAP；场景建好，说明换成动效版那一句；按钮位里有上一个、下一个产品，暂停键在左下角圆点右边（#70）', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.loadGsap).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
    expect(page.ring.getAttribute('aria-label')).toBe(ADS_RING_LIVE_LABEL);
    expect(
      [...page.sticky.querySelectorAll('[data-screen-controls] button')].map(
        (button) => button.textContent,
      ),
    ).toEqual([ADS_PREVIOUS_LABEL, ADS_NEXT_LABEL]);
    const pause = page.button(PRODUCTS_PAUSE_LABEL)!;
    expect(pause.className).toBe('pause-key');
    expect(pause.previousElementSibling?.hasAttribute('data-sound-dot')).toBe(
      true,
    );
  });

  it('没进视口之前、开头的 1500ms：就是静态帧，Halfmile 在中间', async () => {
    const page = await open();
    expect(page.middle()).toBe(HALFMILE);
    page.start(first - 20);
    expect(page.middle()).toBe(HALFMILE);
  });

  it('之后每 3.2 秒转一格；转满七格回到 Halfmile 在中间', async () => {
    const page = await open();
    page.start(first + move + 20);
    expect(page.middle()).toBe(ACME);
    page.advanceTo(first + PERIOD + move + 20);
    expect(page.middle()).toBe((ACME + 1) % 7);
    page.advanceTo(first + 6 * PERIOD + move + 20);
    expect(page.middle()).toBe(HALFMILE);
  });

  it('任何时刻，每个产品在两层里的两叠用同一个变换：后面的版本在下面一层，盖不住任何一张胜出的', async () => {
    const page = await open();
    page.fake.showRatio(1);
    page.fake.advance(10, 10);
    const check = () => {
      page.backStacks.forEach((stack, index) => {
        const twin = page.frontStacks[index]!;
        expect(stack.style.transform).toBe(twin.style.transform);
        expect(stack.style.filter).toBe(twin.style.filter);
        expect(stack.style.zIndex).toBe(twin.style.zIndex);
        expect(stack.closest('.ring-layer')!.classList.contains('back')).toBe(
          true,
        );
        expect(twin.closest('.ring-layer')!.classList.contains('front')).toBe(
          true,
        );
      });
      // 下面一层里只有后面的版本，上面一层里只有胜出的
      expect(
        page.ring.querySelectorAll('.ring-layer.back .ring-card.front'),
      ).toHaveLength(0);
      expect(
        page.ring.querySelectorAll('.ring-layer.front .ring-card:not(.front)'),
      ).toHaveLength(0);
    };
    for (let time = 0; time <= first + 7 * PERIOD; time += 50) {
      page.fake.advance(50, 10);
      check();
    }
    // 拖到一半的时候也一样
    const card = page.frontStacks[2]!.querySelector('.ring-card')!;
    page.pointer('pointerdown', card, 500, 400);
    page.pointer('pointermove', page.window, 430, 402, 20);
    page.pointer('pointermove', page.window, 380, 404, 40);
    check();
  });

  it('暂停：按下以后时间停住，画面留在当前这一帧；再按接着转', async () => {
    const page = await open();
    page.start(first + move / 2);
    const frame = page.frontStacks.map((stack) => stack.style.transform);

    const pause = page.button(PRODUCTS_PAUSE_LABEL)!;
    pause.click();
    expect(pause.getAttribute('aria-label')).toBe(PRODUCTS_RESUME_LABEL);
    page.fake.advance(5000, 10);
    page.handFrames(1000);
    expect(page.frontStacks.map((stack) => stack.style.transform)).toEqual(
      frame,
    );

    pause.click();
    expect(pause.getAttribute('aria-label')).toBe(PRODUCTS_PAUSE_LABEL);
    page.fake.advance(move, 10);
    expect(page.middle()).toBe(ACME);
  });

  it('暂停以后用手转照常：按「下一个产品」转一格，落定以后中间那个亮起来；不自己接着转', async () => {
    const page = await open();
    page.start(100);
    page.button(PRODUCTS_PAUSE_LABEL)!.click();
    page.button(ADS_NEXT_LABEL)!.click();
    page.handFrames(RING_TIMING.bringBase + RING_TIMING.bringPerPlace + 20);
    expect(page.middle()).toBe(ACME);
    page.handFrames(RING_TIMING.fan);
    expect(
      page.backStacks[ACME]!.querySelector<HTMLElement>(
        '[data-ring-fan="left"]',
      )!.style.transform,
    ).toBe('translate(-26px,-10px) rotate(-2deg)');

    page.handFrames(20000);
    page.fake.advance(20000, 10);
    expect(page.middle()).toBe(ACME);
  });

  it('键盘：上一个、下一个产品各转一格', async () => {
    const page = await open();
    page.start(100);
    page.button(ADS_PREVIOUS_LABEL)!.click();
    page.advanceTo(100 + 600);
    expect(page.middle()).toBe(HALFMILE - 1);
    page.button(ADS_NEXT_LABEL)!.click();
    page.button(ADS_NEXT_LABEL)!.click();
    page.advanceTo(100 + 600 + 1200);
    expect(page.middle()).toBe(HALFMILE + 1);
  });

  it('拖：往左拖大约一格的距离，松手落在下一个产品上；拖的时候是「抓住」的手形', async () => {
    const page = await open();
    page.start(100);
    const card = page.frontStacks[HALFMILE]!.querySelector('.ring-card')!;
    page.pointer('pointerdown', card, 800, 500, 0);
    page.pointer('pointermove', page.window, 790, 501, 10);
    expect(page.ring.classList.contains('dragging')).toBe(true);
    page.pointer('pointermove', page.window, 790 - RING_DRAG_STEP, 505, 2000);
    page.pointer('pointerup', page.window, 790 - RING_DRAG_STEP, 505, 2500);
    expect(page.ring.classList.contains('dragging')).toBe(false);
    page.advanceTo(100 + RING_TIMING.settle + 20);
    expect(page.middle()).toBe(ACME);
  });

  it('松手 5 秒内不自己转，之后接着转', async () => {
    const page = await open();
    page.start(100);
    const card = page.frontStacks[HALFMILE]!.querySelector('.ring-card')!;
    page.pointer('pointerdown', card, 800, 500, 0);
    page.pointer('pointermove', page.window, 790, 500, 10);
    page.pointer('pointermove', page.window, 790 - RING_DRAG_STEP, 500, 2000);
    page.pointer('pointerup', page.window, 790 - RING_DRAG_STEP, 500, 2500);
    const resume = 100 + RING_TIMING.settle + RING_TIMING.idle;
    page.advanceTo(resume - 20);
    expect(page.middle()).toBe(ACME);
    page.advanceTo(resume + move + 20);
    expect(page.middle()).toBe(ACME + 1);
  });

  it('竖着拖：一圈不动，交给页面滚动', async () => {
    const page = await open();
    page.start(100);
    const card = page.frontStacks[HALFMILE]!.querySelector('.ring-card')!;
    page.pointer('pointerdown', card, 800, 500, 0);
    page.pointer('pointermove', page.window, 803, 540, 10);
    page.pointer('pointermove', page.window, 700, 600, 20);
    page.pointer('pointerup', page.window, 700, 600, 30);
    expect(page.ring.classList.contains('dragging')).toBe(false);
    page.advanceTo(1000);
    expect(page.middle()).toBe(HALFMILE);
  });

  it('点最边上的产品（胜出的或后面的版本都算）：它转到中间', async () => {
    const page = await open();
    page.start(100);
    const back = page.backStacks[NIBBL]!.querySelector('.ring-card')!;
    page.pointer('pointerdown', back, 1400, 500, 0);
    page.pointer('pointerup', back, 1401, 500, 50);
    page.advanceTo(100 + RING_TIMING.bringBase + 3 * RING_TIMING.bringPerPlace);
    expect(page.middle()).toBe(NIBBL);
  });

  it('退回静态帧：样式、说明原样放回，按钮拿掉', async () => {
    const page = await open();
    page.start(first + move / 3);
    page.button(PRODUCTS_PAUSE_LABEL)!.click();
    await page.toStatic();

    expect(page.sticky.innerHTML).toBe(page.stillSticky);
    expect(page.ring.getAttribute('aria-label')).toBe(ADS_RING_STILL_LABEL);
    expect(page.sticky.querySelectorAll('button')).toHaveLength(
      page.stillSticky.match(/<button\b/g)?.length ?? 0,
    );
  });
});

describe('手机（P-02）：同一个场景，换手机那一圈', () => {
  it('用的是手机那一圈：说明是手机那一句；暂停键在整页一个的圆点旁边；场景建好（屏幕外那四叠由样式放出来）', async () => {
    const page = await open({ layout: 'phone' });

    expect(page.report).not.toHaveBeenCalled();
    expect(page.loadGsap).not.toHaveBeenCalled();
    expect(page.ring.getAttribute('aria-label')).toBe(ADS_RING_PHONE_LABEL);
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
    const pause = page.button(PRODUCTS_PAUSE_LABEL);
    expect(pause).toBeUndefined();
    const corner = page.document.querySelector<HTMLButtonElement>(
      '[data-phone-keys] .pause-key',
    )!;
    expect(corner.getAttribute('aria-label')).toBe(PRODUCTS_PAUSE_LABEL);
    // 桌面那一圈不动
    expect(
      page.sticky.querySelector('[data-ring]')!.getAttribute('aria-label'),
    ).toBe(ADS_RING_STILL_LABEL);
  });

  it('位置照手机那张表：中间在 195、缩到 0.723 倍，看得见的三叠没有模糊；转一格以后 Acme Charge 到中间', async () => {
    const page = await open({ layout: 'phone' });
    page.start(first - 20);

    expect(page.middle()).toBe(HALFMILE);
    expect(page.frontStacks[HALFMILE]!.style.transform).toBe(
      'translate(195.0px,430px) scale(0.7230)',
    );
    for (const stack of page.frontStacks) {
      expect(stack.style.filter).not.toContain('blur');
    }

    page.advanceTo(first + move + 20);
    expect(page.middle()).toBe(ACME);
  });

  it('七个小圆点跟着中间那个产品换：转的时候不动，中间那叠亮起来的那一刻换', async () => {
    const page = await open({ layout: 'phone' });
    const dots = () =>
      [...page.sticky.querySelectorAll('[data-ring-dots] > *')].map((dot) =>
        dot.classList.contains('on'),
      );
    const on = (index: number) => RING_PRODUCTS.map((_, i) => i === index);

    page.start(first + move / 2);
    expect(dots()).toEqual(on(HALFMILE));

    page.advanceTo(first + move + 20);
    expect(dots()).toEqual(on(ACME));
  });

  it('手每移 215px 转一格：往左拖 215px，松手落在下一个产品上', async () => {
    const page = await open({ layout: 'phone' });
    page.start(100);
    const box = {
      left: 0,
      top: 0,
      width: 390,
      height: 844,
      right: 390,
      bottom: 844,
      x: 0,
      y: 0,
    };
    page.ring.getBoundingClientRect = () => box as DOMRect;

    page.pointer('pointerdown', page.frontStacks[HALFMILE]!, 300, 400, 0);
    page.pointer('pointermove', page.window, 300 - 20, 400, 100);
    page.pointer(
      'pointermove',
      page.window,
      300 - 20 - RING_PHONE.dragStep,
      400,
      2000,
    );
    page.pointer(
      'pointerup',
      page.window,
      300 - 20 - RING_PHONE.dragStep,
      400,
      2001,
    );
    page.advanceTo(100 + 1000);

    expect(page.middle()).toBe(ACME);
  });

  it('竖着滑：一圈不动，交给页面滚动（样式里是 touch-action: pan-y）', async () => {
    const page = await open({ layout: 'phone' });
    page.start(100);
    const card = page.frontStacks[HALFMILE]!.querySelector('.ring-card')!;
    page.pointer('pointerdown', card, 200, 400, 0);
    page.pointer('pointermove', page.window, 203, 440, 10);
    page.pointer('pointermove', page.window, 120, 520, 20);
    page.pointer('pointerup', page.window, 120, 520, 30);

    expect(page.ring.classList.contains('dragging')).toBe(false);
    page.advanceTo(1000);
    expect(page.middle()).toBe(HALFMILE);
  });

  it('退回静态帧：样式、说明、藏着的四叠、小圆点都原样放回，暂停键拿掉', async () => {
    const page = await open({ layout: 'phone' });
    page.start(first + 2 * PERIOD + move + 20);

    await page.toStatic();

    // 比的是 DOM 树，不管属性的先后：happy-dom 在最后一条内联样式去掉时把 style 属性也删了，
    // 放回去时排到最后（浏览器里会留下 style=""，顺序不变）
    const still = page.document.createElement('div');
    still.innerHTML = page.stillSticky;
    const now = page.document.createElement('div');
    now.innerHTML = page.sticky.innerHTML;
    expect(now.isEqualNode(still)).toBe(true);
    expect(page.document.querySelectorAll('.pause-key')).toHaveLength(0);
  });
});
