import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { gsap } from 'gsap';
import { Window } from 'happy-dom';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { SceneMode } from '../scenes/mode';
import {
  createSceneRuntime,
  SCENE_READY_ATTRIBUTE,
  SCENE_SELECTOR,
  STICKY_SELECTOR,
} from '../scenes/runtime';
import { DOT_CLINK, sound } from '../scenes/sound';
import endingScene from './06-ending.scene';
import EndingScreen from './EndingScreen.astro';
import {
  ENDING_CLINK,
  ENDING_TIMING,
  endingPhone,
  periodDrop,
  periodOffset,
  PHONE_FOOTER_RISE,
} from './ending-motion';

// 第 6 屏的场景模块（M-06）接到骨架的运行时上：真的 EndingScreen、真的 GSAP 内核，
// ScrollTrigger 换成假的（和 src/scenes/runtime.test.ts 一样），测试自己把时间线拨到某个进度代替滚动。
// 公式在 ending-motion.test.ts；这里看页面上写得对不对、按钮什么时候能聚焦、能不能原样倒回去。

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
  html = await container.renderToString(EndingScreen);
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
    loaders: new Map([['06-ending', async () => ({ default: endingScene })]]),
    readMode: () => mode,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap: async () => ({ gsap, ScrollTrigger }),
    report,
  });
  await runtime.apply();

  const find = (selector: string) =>
    sticky.querySelector<HTMLElement>(selector)!;
  const lines = [...sticky.querySelectorAll<HTMLElement>('[data-ending-line]')];
  const dot = find('[data-ending-dot]');
  const shadow = find('[data-ending-shadow]');
  const intro = find('[data-ending-intro]');
  const products = find('[data-ending-products]');
  const actions = find('[data-ending-actions]');
  const moving = [...lines, dot, shadow, intro, products, actions];
  return {
    document,
    scene: scenes[0]!,
    sticky,
    stillSticky,
    report,
    lines,
    dot,
    shadow,
    intro,
    products,
    actions,
    buttons: [...actions.querySelectorAll<HTMLElement>('a')],
    /** 要动的元素里，这时带着样式（没在静态帧的样子）的 */
    styled: () => moving.filter((element) => element.hasAttribute('style')),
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

describe('第 6 屏接到运行时上', () => {
  it('第 6 屏是一个场景，名字叫 06-ending，外层 2.5 个屏高', () => {
    expect(html).toMatch(
      /data-scene="06-ending"[^>]*style="--scene-length: 2.5"[\s\S]*data-scene-sticky[\s\S]*data-screen="06-ending"/,
    );
  });

  it('HTML 照旧是静态帧：要动的元素都没有写死的样式', () => {
    const window = new Window();
    window.document.body.innerHTML = html;

    expect(window.document.querySelectorAll('[data-ending-line]')).toHaveLength(
      2,
    );
    expect(
      window.document.querySelectorAll(
        '[data-ending-line] [style], [data-ending-line][style], .footer [style]',
      ),
    ).toHaveLength(0);
  });

  it('动效模式：场景建好，没出错', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
  });
});

describe('进度 0：还什么都没出场', () => {
  it('两行大字整行藏在各自的底边下面', async () => {
    const page = await open();
    page.scrub(0);

    for (const line of page.lines) {
      expect(line.style.transform).toBe('translate3d(0, 100.000%, 0)');
      expect(line.style.getPropertyValue('clip-path')).toBe(
        'inset(0 0 100.000% 0)',
      );
    }
  });

  it('句号还在上面等着，藏起来；地上没有影子', async () => {
    const page = await open();
    page.scrub(0);

    expect(page.dot.style.visibility).toBe('hidden');
    expect(page.shadow.style.opacity).toBe('0');
  });

  // visibility: hidden 的链接浏览器不让聚焦、也点不到。happy-dom 不管这一条，
  // 真浏览器里按 Tab 的检查在 PR 的证据里（Playwright 的 Chromium）
  it('介绍、产品名、按钮都藏着（visibility: hidden，按钮因此聚焦不到）', async () => {
    const page = await open();
    page.scrub(0);

    for (const element of [page.intro, page.products, page.actions]) {
      expect(element.style.visibility).toBe('hidden');
    }
  });
});

describe('一段一段走', () => {
  it('0.4 时两行大字露全，回到静态帧的样子（不留裁切）', async () => {
    const page = await open();
    page.scrub(ENDING_TIMING.period.start);

    for (const line of page.lines)
      expect(line.hasAttribute('style')).toBe(false);
  });

  it('句号落下时往上错开，照 periodOffset', async () => {
    const page = await open();
    for (const progress of [0.45, 0.5, 0.56, 0.58]) {
      page.scrub(progress);
      expect(page.dot.style.transform, `进度 ${progress}`).toBe(
        `translate3d(0, ${periodOffset(progress).toFixed(2)}px, 0)`,
      );
      expect(page.dot.style.visibility).toBe('');
    }
  });

  it('句号落定（0.6）就是静态帧的位置，影子全实', async () => {
    const page = await open();
    page.scrub(ENDING_TIMING.period.settle);

    expect(page.dot.hasAttribute('style')).toBe(false);
    expect(page.shadow.hasAttribute('style')).toBe(false);
  });

  it('下面三样依次出现：介绍先，按钮最后', async () => {
    const page = await open();
    page.scrub(ENDING_TIMING.products.start);

    expect(Number(page.intro.style.opacity)).toBeGreaterThan(0);
    expect(page.products.style.visibility).toBe('hidden');
    expect(page.actions.style.visibility).toBe('hidden');

    page.scrub(ENDING_TIMING.actions.start + 0.01);
    expect(Number(page.actions.style.opacity)).toBeGreaterThan(0);
    expect(page.actions.style.visibility).toBe('');
  });
});

describe('进度 1：结束画面就是静态帧', () => {
  it('所有动过的元素都回到静态帧的样子，和渲染出来的一样', async () => {
    const page = await open();
    page.scrub(0.5);
    page.scrub(1);

    expect(page.styled()).toEqual([]);
    expect(page.sticky.innerHTML).toBe(page.stillSticky);
  });

  it('两个按钮能聚焦', async () => {
    const page = await open();
    page.scrub(1);

    for (const button of page.buttons) {
      button.focus();
      expect(page.document.activeElement).toBe(button);
    }
  });

  it('按钮出全以后到 1 一直停着', async () => {
    const page = await open();
    for (const progress of [ENDING_TIMING.actions.end, 0.9, 0.99, 1]) {
      page.scrub(progress);
      expect(page.styled(), `进度 ${progress}`).toEqual([]);
    }
  });
});

describe('往回滚', () => {
  it('原样倒回去：同一个进度是同一个样子', async () => {
    const page = await open();
    const snapshot = () => page.sticky.innerHTML;
    const seen = new Map<number, string>();
    const marks = [0, 0.1, 0.3, 0.45, 0.55, 0.58, 0.65, 0.75, 0.9, 1];
    for (const progress of marks) {
      page.scrub(progress);
      seen.set(progress, snapshot());
    }
    for (const progress of [...marks].reverse()) {
      page.scrub(progress);
      expect(snapshot(), `进度 ${progress}`).toBe(seen.get(progress));
    }
  });

  it('焦点在按钮上时往回滚到按钮藏起来：焦点离开按钮', async () => {
    const page = await open();
    page.scrub(1);
    page.buttons[1]!.focus();
    page.scrub(0.3);

    expect(page.actions.style.visibility).toBe('hidden');
    expect(page.document.activeElement).not.toBe(page.buttons[1]);
  });
});

describe('退回静态帧', () => {
  it('环境变了（比如窗口拉窄到手机的宽度）：全部原样放回去，和渲染出来的一样', async () => {
    const page = await open();
    page.scrub(0.5);
    await page.switchTo('static');

    expect(page.sticky.innerHTML).toBe(page.stillSticky);
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(false);
  });

  it('画面不全（找不到句号）：报错，整页退回静态帧', async () => {
    const window = new Window();
    const document = window.document as unknown as Document;
    document.body.innerHTML = html;
    document.querySelector('[data-ending-dot]')!.remove();
    const report = vi.fn();
    const runtime = createSceneRuntime({
      root: document.documentElement,
      scenes: [...document.querySelectorAll<HTMLElement>(SCENE_SELECTOR)],
      loaders: new Map([['06-ending', async () => ({ default: endingScene })]]),
      readMode: () => 'motion',
      watchMode: () => {},
      loadGsap: async () => ({ gsap, ScrollTrigger }),
      report,
    });
    await runtime.apply();

    expect(report).toHaveBeenCalledOnce();
    expect(String(report.mock.calls[0]![0])).toContain('第 6 屏');
    expect(document.documentElement.getAttribute('data-scene-mode')).toBe(
      'static',
    );
  });
});

describe('声音（M-10）', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** 一格一格往前拨（每格 0.01），像一点一点滚过去 */
  const walk = (
    page: Awaited<ReturnType<typeof open>>,
    from: number,
    to: number,
  ) => {
    const steps = Math.round(Math.abs(to - from) * 100);
    for (let step = 1; step <= steps; step++) {
      page.scrub(from + ((to - from) * step) / steps);
    }
  };

  /**
   * 当作声音开着、这一屏固定在屏幕上，记下响了几声。
   * 真的出声（音频上下文）在 sound.test.ts 和 tests/home-sound.test.ts 里试
   */
  function listen(page: Awaited<ReturnType<typeof open>>, onScreen = true) {
    vi.spyOn(sound, 'on', 'get').mockReturnValue(true);
    vi.spyOn(page.sticky, 'getBoundingClientRect').mockReturnValue({
      top: onScreen ? 0 : 900,
      bottom: onScreen ? 900 : 1800,
    } as DOMRect);
    return vi.spyOn(sound, 'clink').mockImplementation(() => {});
  }

  it('这一屏的设计稿左下角没有圆点：没有开关，用的是别的屏打开的同一个声音', async () => {
    const page = await open();

    expect(page.sticky.querySelector('[data-sound-dot]')).toBeNull();
    expect(page.sticky.querySelector('button.sound-toggle')).toBeNull();
  });

  it('开着声音往下滚：句号落定（0.6）那一下响一声；第一次落地（0.54）不响', async () => {
    const page = await open();
    const clink = listen(page);

    walk(page, 0, 0.59);
    expect(clink).not.toHaveBeenCalled();

    page.scrub(ENDING_CLINK.at);
    expect(clink).toHaveBeenCalledTimes(1);
    expect(clink).toHaveBeenCalledWith(DOT_CLINK.pitch, DOT_CLINK.volume);

    walk(page, 0.6, 1);
    expect(clink).toHaveBeenCalledTimes(1);
  });

  it('往回滚不响；在落定附近来回滚不重复响；退到第一次落地之前再滚下来，又响一声', async () => {
    const page = await open();
    const clink = listen(page);

    walk(page, 0, 1);
    walk(page, 1, 0.55);
    walk(page, 0.55, 0.7);
    expect(clink).toHaveBeenCalledTimes(1);

    walk(page, 0.7, 0.5);
    expect(clink).toHaveBeenCalledTimes(1);
    walk(page, 0.5, 1);
    expect(clink).toHaveBeenCalledTimes(2);
  });

  it('这一屏还没滚到、一下跳过去：不响', async () => {
    const page = await open();
    const clink = listen(page, false);

    page.scrub(0.8);

    expect(clink).not.toHaveBeenCalled();
  });

  it('声音关着：滚过去不响', async () => {
    const page = await open();
    const clink = vi.spyOn(sound, 'clink');

    walk(page, 0, 1);

    expect(sound.on).toBe(false);
    expect(clink).not.toHaveBeenCalled();
  });
});

describe('手机（#101）：照桌面跟着滚动，画手机那一份', () => {
  async function openPhone() {
    const window = new Window({ width: 390, height: 844 });
    const document = window.document as unknown as Document;
    document.body.innerHTML = html;
    const scene = document.querySelector<HTMLElement>(SCENE_SELECTOR)!;
    const sticky = document.querySelector<HTMLElement>(STICKY_SELECTOR)!;
    const stillSticky = sticky.innerHTML;
    let mode: SceneMode = 'motion';
    let notify = () => {};
    const report = vi.fn();
    const runtime = createSceneRuntime({
      root: document.documentElement,
      scenes: [scene],
      loaders: new Map([['06-ending', async () => ({ default: endingScene })]]),
      readMode: () => mode,
      readLayout: () => 'phone',
      watchMode: (onChange) => {
        notify = onChange;
      },
      loadGsap: async () => ({ gsap, ScrollTrigger }),
      report,
    });
    await runtime.apply();
    const phone = sticky.querySelector<HTMLElement>('[data-phone-ending]')!;
    const find = (name: string) =>
      phone.querySelector<HTMLElement>(`[data-phone-ending-${name}]`)!;
    const actions = find('actions');
    return {
      scene,
      sticky,
      stillSticky,
      report,
      lines: [
        ...phone.querySelectorAll<HTMLElement>('[data-phone-ending-line]'),
      ],
      dot: find('dot'),
      shadow: find('shadow'),
      footer: [find('intro'), find('products'), actions],
      actions,
      desktop: [
        ...sticky.querySelectorAll<HTMLElement>(
          '[data-ending-line], [data-ending-dot], [data-ending-intro]',
        ),
      ],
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

  /** 这一格现在往下错开多少像素 */
  const shift = (element: HTMLElement) =>
    Number(
      /translate3d\(0, (-?[\d.]+)px, 0\)/.exec(element.style.transform)?.[1] ??
        0,
    );

  it('同一个场景、外层 2.5 个屏高（不再是 phone="still"）；桌面那一份不动', async () => {
    const page = await openPhone();
    page.scrub(0.3);

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute('data-scene-phone')).toBe(false);
    expect(page.scene.getAttribute('style')).toContain('--scene-length: 2.5');
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
    for (const element of page.desktop) {
      expect(element.hasAttribute('style')).toBe(false);
    }
  });

  it('进度 0：两行藏在各自的底边下面，句号藏着，下面三样藏着', async () => {
    const page = await openPhone();
    page.scrub(0);
    for (const line of page.lines) {
      expect(line.style.transform).toBe('translate3d(0, 100.000%, 0)');
    }
    expect(page.dot.style.visibility).toBe('hidden');
    for (const element of page.footer) {
      expect(element.style.visibility).toBe('hidden');
    }
  });

  it('句号从屏高 0.8 的地方落下，弹起高度按句号大小换算（56 ÷ 186 × 44）', async () => {
    const page = await openPhone();
    const drop = endingPhone(0);
    expect(drop.fall).toBeCloseTo(844 * 0.8, 6);
    expect(drop.bounce).toBeCloseTo((44 * 56) / 186, 6);

    page.scrub(0.45);
    expect(shift(page.dot)).toBeCloseTo(periodDrop(0.45, drop), 1);
    page.scrub(ENDING_TIMING.period.bounce);
    expect(shift(page.dot)).toBeCloseTo(-drop.bounce, 1);
    page.scrub(ENDING_TIMING.period.settle);
    expect(page.dot.hasAttribute('style')).toBe(false);
    expect(page.shadow.hasAttribute('style')).toBe(false);
  });

  it('下面三样依次出现、往上走 16：介绍先，按钮最后', async () => {
    const page = await openPhone();
    page.scrub(ENDING_TIMING.intro.start);
    for (const element of page.footer) {
      expect(element.style.visibility).toBe('hidden');
    }
    page.scrub(ENDING_TIMING.products.start);
    const [intro, products, actions] = page.footer;
    expect(intro!.style.visibility).toBe('');
    expect(shift(intro!)).toBeGreaterThan(0);
    expect(shift(intro!)).toBeLessThan(PHONE_FOOTER_RISE);
    expect(products!.style.visibility).toBe('hidden');
    expect(actions!.style.visibility).toBe('hidden');
  });

  it('进度 1：和渲染出来的静态帧一模一样；退回静态帧也一样', async () => {
    const page = await openPhone();
    page.scrub(0.5);
    page.scrub(1);
    expect(page.sticky.innerHTML).toBe(page.stillSticky);

    page.scrub(0.3);
    await page.switchTo('static');
    expect(page.sticky.innerHTML).toBe(page.stillSticky);
  });

  it('开着声音往下滚：句号落定（0.6）那一下响一声', async () => {
    const page = await openPhone();
    vi.spyOn(sound, 'on', 'get').mockReturnValue(true);
    vi.spyOn(page.sticky, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      bottom: 844,
    } as DOMRect);
    const clink = vi.spyOn(sound, 'clink').mockImplementation(() => {});
    for (let step = 1; step <= 100; step++) page.scrub(step / 100);

    expect(clink).toHaveBeenCalledTimes(1);
    expect(clink).toHaveBeenCalledWith(DOT_CLINK.pitch, DOT_CLINK.volume);
    expect(ENDING_CLINK.at).toBe(ENDING_TIMING.period.settle);
    vi.restoreAllMocks();
  });
});
