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
import { CREATORS_PAUSE_LABEL, CREATORS_RESUME_LABEL } from '../data/creators';
import { SOUND_TOGGLE_LABEL } from '../data/site';
import { SCENE_CUE_ATTRIBUTE, SCENE_ONLY_ATTRIBUTE } from '../media/video';
import type { SceneMode } from '../scenes/mode';
import {
  createSceneRuntime,
  SCENE_READY_ATTRIBUTE,
  SCENE_SELECTOR,
  STICKY_SELECTOR,
} from '../scenes/runtime';
import { DOT_CLINK, sound } from '../scenes/sound';
import {
  fakeClockEnvironment,
  withoutSoundToggle,
} from '../scenes/test-helpers';
import creatorsScene, { phone as creatorsPhone } from './04-creators.scene';
import CreatorsScreen from './CreatorsScreen.astro';
import {
  CREATORS_CLINK,
  FEED_DRIFT,
  FEED_IMAGES,
  feedOffset,
  feedTransform,
  MAIN_FRAME,
  periodOffset,
  planFeed,
  slotOffset,
} from './creators-feed';

// 第 4 屏的场景模块（M-05）接到骨架的运行时上：真的 CreatorsScreen、真的 GSAP 内核，
// ScrollTrigger 换成假的（和 src/scenes/runtime.test.ts 一样），测试自己把时间线拨到某个进度代替滚动。
// 每一列、句号怎么动的公式在 creators-feed.test.ts；这里看页面上改得对不对、能不能原样倒回去。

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
  html = await container.renderToString(CreatorsScreen);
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
  // 两侧四列一直慢慢刷用的钟（#68）：视口、页面可见、动画帧都是假的，测试自己推
  const clock = fakeClockEnvironment();
  const runtime = createSceneRuntime({
    root: document.documentElement,
    scenes,
    loaders: new Map([
      ['04-creators', async () => ({ default: creatorsScene })],
    ]),
    readMode: () => mode,
    watchMode: (onChange) => {
      notify = onChange;
    },
    loadGsap: async () => ({ gsap, ScrollTrigger }),
    clockEnvironment: clock.environment,
    report,
  });
  await runtime.apply();

  const find = (selector: string) =>
    sticky.querySelector<HTMLElement>(selector)!;
  return {
    scene: scenes[0]!,
    sticky,
    stillSticky,
    report,
    clock,
    pause: () => sticky.querySelector<HTMLButtonElement>('button.pause-key'),
    main: find('[data-feed-main]'),
    period: find('[data-feed-period]'),
    sticker: find('[data-feed-sticker]'),
    handle: find('[data-feed-handle]'),
    shade: find('[data-feed-shade]'),
    video: find('[data-feed-main] video[data-example-video]'),
    /** 两侧那两格视频（#78） */
    sideVideos: () => [
      ...sticky.querySelectorAll<HTMLVideoElement>(
        `video[${SCENE_ONLY_ATTRIBUTE}]`,
      ),
    ],
    fills: () => [...sticky.querySelectorAll<HTMLElement>('[data-feed-fill]')],
    column: (index: number) => [
      ...sticky.querySelectorAll<HTMLElement>(`[data-feed-column="${index}"]`),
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

describe('第 4 屏接到运行时上', () => {
  it('第 4 屏是一个场景，名字叫 04-creators，外层 4 个屏高', () => {
    expect(html).toMatch(
      /data-scene="04-creators"[^>]*style="--scene-length: 4"[\s\S]*data-scene-sticky[\s\S]*data-screen="04-creators"/,
    );
  });

  it('动效模式：场景建好，没出错', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
  });
});

describe('往上补的格子', () => {
  it('每一列补的格子数、位置、图都照 creators-feed.ts', async () => {
    const page = await open();
    const fills = page.fills();

    for (const column of planFeed()) {
      const mine = fills.filter(
        (fill) => fill.dataset.feedColumn === String(column.index),
      );
      expect(
        mine.map((fill) => [fill.style.top, fill.dataset.feedImage]),
        `第 ${column.index} 列`,
      ).toEqual(column.fills.map((slot) => [`${slot.top}px`, slot.file]));
    }
  });

  it('补的是这一屏已有的达人画面：对读屏隐藏，图没有说明，没有新的图片地址', async () => {
    const page = await open();
    const stillSources = new Set(
      [...page.sticky.querySelectorAll('img')]
        .filter((img) => !img.closest('[data-feed-fill]'))
        .map((img) => img.getAttribute('src')),
    );

    for (const fill of page.fills()) {
      expect(fill.getAttribute('aria-hidden')).toBe('true');
      expect(FEED_IMAGES).toContain(fill.dataset.feedImage);
      const img = fill.querySelector('img')!;
      expect(img.getAttribute('alt')).toBe('');
      expect(stillSources.has(img.getAttribute('src'))).toBe(true);
      expect(fill.querySelector('video')).toBeNull();
    }
  });

  it('补的格子画在别的东西下面：排在这一屏所有视频前面', async () => {
    const page = await open();
    const figures = [...page.sticky.querySelectorAll('figure')];
    const fills = page.fills().length;

    expect(fills).toBeGreaterThan(0);
    expect(
      figures
        .slice(0, fills)
        .every((figure) => figure.hasAttribute('data-feed-fill')),
    ).toBe(true);
  });
});

describe('跟着进度走', () => {
  it('0 → 0.6：每一列整列往下错开同样多，主视频跟着中间那列走（整个在画布外面的格子接到这一列另一头，#68）', async () => {
    const page = await open();
    const plan = planFeed();

    for (const progress of [0, 0.2, 0.45]) {
      page.scrub(progress);
      for (const column of plan) {
        const offset = feedOffset(column, progress);
        for (const element of page.column(column.index)) {
          const top =
            element === page.main
              ? MAIN_FRAME.top
              : parseFloat(element.style.top);
          const moved = slotOffset(column, top, progress, 0);
          expect(element.style.transform, `进度 ${progress}`).toBe(
            feedTransform(moved, element !== page.main),
          );
          // 画布上看得见的都和整列一起走
          const y = top + moved;
          if (y < 900 && y + column.height > 0) expect(moved).toBe(offset);
        }
      }
    }
  });

  it('0.6 以后各列回到静态帧：样式和接入前一字不差', async () => {
    const page = await open();
    const probe = page.sticky.ownerDocument.createElement('div');
    probe.innerHTML = page.stillSticky;
    const before = [...probe.querySelectorAll('[data-feed-column]')].map(
      (element) => element.getAttribute('style'),
    );
    page.scrub(0.3);
    page.scrub(0.6);

    const statics = [
      ...page.sticky.querySelectorAll<HTMLElement>(
        '[data-feed-column]:not([data-feed-fill])',
      ),
    ];
    expect(statics.map((element) => element.getAttribute('style'))).toEqual(
      before,
    );
  });

  it('句号：0.6 之前在画布上面，0.6 → 0.75 落下弹一次，0.75 以后在静态帧的位置', async () => {
    const page = await open();

    page.scrub(0.3);
    expect(page.period.style.transform).toBe(feedTransform(-900, false));
    page.scrub(0.65);
    expect(page.period.style.transform).toBe(
      feedTransform(periodOffset(0.65), false),
    );
    page.scrub(0.75);
    expect(page.period.hasAttribute('style')).toBe(false);
    page.scrub(1);
    expect(page.period.hasAttribute('style')).toBe(false);
  });

  it('贴纸、账号名和它下面那层暗：0.75 之前透明，之后出来；一直在读屏能读到的地方', async () => {
    const page = await open();

    page.scrub(0.5);
    for (const element of [page.sticker, page.handle, page.shade]) {
      expect(element.style.opacity).toBe('0');
      expect(element.style.visibility).toBe('');
      expect(element.style.display).toBe('');
    }
    page.scrub(0.8);
    expect(Number(page.sticker.style.opacity)).toBeGreaterThan(
      Number(page.handle.style.opacity),
    );
    page.scrub(1);
    for (const element of [page.sticker, page.handle, page.shade]) {
      expect(element.hasAttribute('style')).toBe(false);
    }
  });

  it('中间那条：过了 0.75 才让它播，往回滚过 0.75 就收回', async () => {
    const page = await open();

    page.scrub(0.7);
    expect(page.video.hasAttribute(SCENE_CUE_ATTRIBUTE)).toBe(false);
    page.scrub(0.75);
    expect(page.video.hasAttribute(SCENE_CUE_ATTRIBUTE)).toBe(true);
    page.scrub(1);
    expect(page.video.hasAttribute(SCENE_CUE_ATTRIBUTE)).toBe(true);
    page.scrub(0.74);
    expect(page.video.hasAttribute(SCENE_CUE_ATTRIBUTE)).toBe(false);
  });

  it('进度 1、钟还没走：除了往上补的格子、暂停键和声音开关，和静态帧一模一样', async () => {
    const page = await open();

    page.scrub(0.4);
    page.scrub(1);
    const withoutFills = page.sticky.cloneNode(true) as HTMLElement;
    for (const extra of withoutFills.querySelectorAll('[data-feed-fill]')) {
      extra.remove();
    }
    for (const video of withoutFills.querySelectorAll('video')) {
      video.removeAttribute(SCENE_CUE_ATTRIBUTE);
    }

    expect(withoutSoundToggle(withoutFills)).toBe(page.stillSticky);
  });

  it('往回滚原样倒回去：同一个进度，前后两次写到页面上的一样', async () => {
    const page = await open();
    const snapshot = () => page.sticky.innerHTML;

    page.scrub(0.33);
    const forward = snapshot();
    page.scrub(1);
    page.scrub(0.7);
    page.scrub(0.33);

    expect(snapshot()).toBe(forward);
  });
});

describe('两侧四列一直慢慢往上刷（#68）', () => {
  /** 这一格现在往下错开多少像素（没有 transform 就是 0） */
  const shift = (element: HTMLElement) =>
    Number(
      /translate3d\(0, (-?[\d.]+)px, 0\)/.exec(element.style.transform)?.[1] ??
        0,
    );
  /** 两侧四列里静态帧就有的格子 */
  const sideStatics = (page: Awaited<ReturnType<typeof open>>) =>
    [0, 1, 3, 4].flatMap((index) =>
      page
        .column(index)
        .filter((element) => !element.hasAttribute('data-feed-fill')),
    );

  it('钟六成进了视口才走；句号落下以后两侧四列还在往上走，中间那列和主视频不动', async () => {
    const page = await open();
    page.scrub(1);
    page.clock.advance(1000);
    expect(sideStatics(page).every((element) => shift(element) === 0)).toBe(
      true,
    );

    page.clock.showRatio(1);
    page.clock.advance(5000);

    for (const index of [0, 1, 3, 4]) {
      const frame = page
        .column(index)
        .find((element) => !element.hasAttribute('data-feed-fill'))!;
      // 第一帧不算时间：走了 5 秒少一帧
      expect(shift(frame), `第 ${index} 列`).toBeLessThan(
        -FEED_DRIFT[index]! * 4.9,
      );
      expect(shift(frame), `第 ${index} 列`).toBeGreaterThan(
        -FEED_DRIFT[index]! * 5.01,
      );
    }
    for (const element of page.column(MAIN_FRAME.column)) {
      if (element.hasAttribute('data-feed-fill')) continue;
      expect(element.style.transform).toBe('');
    }
    expect(page.main.hasAttribute('style')).toBe(false);
  });

  it('不在视口里、页面看不见时停住', async () => {
    const page = await open();
    page.scrub(1);
    page.clock.showRatio(1);
    page.clock.advance(1000);
    const at = sideStatics(page).map(shift);

    page.clock.showRatio(0);
    page.clock.advance(3000);
    expect(sideStatics(page).map(shift)).toEqual(at);

    page.clock.showRatio(1);
    page.clock.setPageVisible(false);
    page.clock.advance(3000);
    expect(sideStatics(page).map(shift)).toEqual(at);
  });

  it('暂停键：一直看得见，在左下角圆点右边、声音开关后面（#70）；按下停住、名称换成「继续播放」，再按接着走', async () => {
    const page = await open();
    page.scrub(1);
    page.clock.showRatio(1);
    page.clock.advance(1000);
    const button = page.pause()!;

    expect(button.previousElementSibling?.className).toBe('sound-toggle');
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-label')).toBe(CREATORS_PAUSE_LABEL);

    button.click();
    expect(button.getAttribute('aria-label')).toBe(CREATORS_RESUME_LABEL);
    const at = sideStatics(page).map(shift);
    page.clock.advance(3000);
    expect(sideStatics(page).map(shift)).toEqual(at);

    // 暂停时跟着滚动的那一段照常
    page.scrub(0.3);
    expect(sideStatics(page).map(shift)).not.toEqual(at);
    page.scrub(1);

    button.click();
    expect(button.getAttribute('aria-label')).toBe(CREATORS_PAUSE_LABEL);
    page.clock.advance(1000);
    expect(sideStatics(page).map(shift)).not.toEqual(at);
  });
});

describe('两侧那两格视频（#78）', () => {
  const cued = (video: HTMLVideoElement) =>
    video.hasAttribute(SCENE_CUE_ATTRIBUTE);

  it('两格：唇釉在左二列、护肤在右二列；框和别的格子一样（同样暗、同样糊），对读屏隐藏', async () => {
    const page = await open();
    const videos = page.sideVideos();

    expect(videos).toHaveLength(2);
    expect(
      videos.map(
        (video) =>
          /creator-[a-z]+/.exec(video.querySelector('source')!.src)?.[0],
      ),
    ).toEqual(['creator-zhuhong', 'creator-dew']);
    for (const video of videos) {
      const figure = video.closest('figure')!;
      expect(figure.className).toBe(
        page.column(0).find((element) => !element.querySelector('video'))!
          .className,
      );
      expect(figure.getAttribute('aria-hidden')).toBe('true');
      expect(video.hasAttribute('aria-label')).toBe(false);
    }
    expect(page.sideVideos()).not.toContain(page.video);
  });

  it('快刷那一段和句号落下的时候不让它们播（显示封面图）；句号落定（0.75）以后和中间那条一起让它们播，往回滚收回', async () => {
    const page = await open();

    for (const progress of [0, 0.3, 0.6, 0.7, 0.749]) {
      page.scrub(progress);
      expect(page.sideVideos().map(cued), `进度 ${progress}`).toEqual([
        false,
        false,
      ]);
    }
    page.scrub(0.75);
    expect(page.sideVideos().map(cued)).toEqual([true, true]);
    expect(cued(page.video as HTMLVideoElement)).toBe(true);
    page.scrub(1);
    expect(page.sideVideos().map(cued)).toEqual([true, true]);
    page.scrub(0.5);
    expect(page.sideVideos().map(cued)).toEqual([false, false]);
  });

  it('按暂停：这两格也停（收回）；再按又让它们播。中间那条照它自己的规则', async () => {
    const page = await open();
    page.scrub(1);
    page.clock.showRatio(1);
    page.clock.advance(500);
    const button = page.pause()!;

    button.click();
    expect(page.sideVideos().map(cued)).toEqual([false, false]);
    expect(cued(page.video as HTMLVideoElement)).toBe(true);
    // 暂停时往回滚再滚下来，也还是停着
    page.scrub(0.5);
    page.scrub(1);
    expect(page.sideVideos().map(cued)).toEqual([false, false]);

    button.click();
    expect(page.sideVideos().map(cued)).toEqual([true, true]);
  });

  it('跟着格子一起往上刷：视频格就是静态帧那一格，往上补的格子里没有视频', async () => {
    const page = await open();
    page.scrub(1);
    page.clock.showRatio(1);
    page.clock.advance(3000);

    for (const video of page.sideVideos()) {
      expect(video.closest('figure')!.style.transform).toMatch(
        /^translate3d\(0, -[\d.]+px, 0\) scaleY/,
      );
      expect(video.closest('[data-feed-fill]')).toBeNull();
    }
    for (const fill of page.fills()) {
      expect(fill.querySelector('video')).toBeNull();
    }
  });
});

describe('退回静态帧', () => {
  it('换到静态帧：补的格子和暂停按钮拿掉，钟停掉，样式和视频的属性都放回去，和接入前一模一样', async () => {
    const page = await open();
    page.scrub(0.8);
    page.clock.showRatio(1);
    page.clock.advance(4000);

    await page.switchTo('static');

    expect(page.sticky.innerHTML).toBe(page.stillSticky);
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(false);
    expect(page.clock.running()).toBe(false);
    expect(page.clock.watchers()).toEqual({ viewport: 0, page: 0 });
  });

  it('换回动效：重新建好，又从当前进度摆起', async () => {
    const page = await open();
    await page.switchTo('static');
    await page.switchTo('motion');

    expect(page.report).not.toHaveBeenCalled();
    expect(page.fills().length).toBe(
      planFeed().reduce((sum, column) => sum + column.fills.length, 0),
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
      top: onScreen ? 0 : -1800,
      bottom: onScreen ? 900 : -900,
    } as DOMRect);
    return vi.spyOn(sound, 'clink').mockImplementation(() => {});
  }

  it('左下角圆点换成全站同一个声音开关：纸色；重复出现的那几个之一，对读屏隐藏、不进 Tab 顺序', async () => {
    const page = await open();
    const toggles = page.sticky.querySelectorAll<HTMLElement>(
      'button.sound-toggle',
    );
    const dot = page.sticky.querySelector<HTMLElement>('[data-sound-dot]')!;

    expect(toggles).toHaveLength(1);
    expect(toggles[0]!.dataset.tone).toBe('paper');
    expect(toggles[0]!.getAttribute('aria-label')).toBe(SOUND_TOGGLE_LABEL);
    expect(toggles[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(toggles[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(toggles[0]!.tabIndex).toBe(-1);
    expect(dot.hidden).toBe(true);
  });

  it('开着声音往下滚：句号落定（0.75）那一下响一声；第一次落地（0.69）不响', async () => {
    const page = await open();
    const clink = listen(page);

    walk(page, 0, 0.74);
    expect(clink).not.toHaveBeenCalled();

    page.scrub(CREATORS_CLINK.at);
    expect(clink).toHaveBeenCalledTimes(1);
    expect(clink).toHaveBeenCalledWith(DOT_CLINK.pitch, DOT_CLINK.volume);

    walk(page, 0.75, 1);
    expect(clink).toHaveBeenCalledTimes(1);
  });

  it('往回滚不响；在落定附近来回滚不重复响；退到第一次落地之前再滚下来，又响一声', async () => {
    const page = await open();
    const clink = listen(page);

    walk(page, 0, 1);
    walk(page, 1, 0.7);
    walk(page, 0.7, 0.8);
    expect(clink).toHaveBeenCalledTimes(1);

    walk(page, 0.8, 0.68);
    expect(clink).toHaveBeenCalledTimes(1);
    walk(page, 0.68, 0.8);
    expect(clink).toHaveBeenCalledTimes(2);
  });

  it('这一屏不在屏幕上时一下跳过去（按 End、点链接）：不响', async () => {
    const page = await open();
    const clink = listen(page, false);

    page.scrub(1);

    expect(clink).not.toHaveBeenCalled();
  });

  it('声音关着：滚过去不响', async () => {
    const page = await open();
    const clink = vi.spyOn(sound, 'clink');

    walk(page, 0, 1);

    expect(sound.on).toBe(false);
    expect(clink).not.toHaveBeenCalled();
  });

  it('视频本身永远不出声：一直是静音的', async () => {
    const page = await open();

    walk(page, 0, 1);

    expect(page.video.hasAttribute('muted')).toBe(true);
  });
});

describe('手机（P-02）：一个屏高，只有中间那条视频播', () => {
  async function openPhone() {
    const container = await AstroContainer.create();
    const markup = await container.renderToString(CreatorsScreen);
    const window = new Window({ width: 390, height: 844 });
    const document = window.document as unknown as Document;
    document.body.innerHTML = `${markup}<div data-phone-corners data-tone="ink"><span data-phone-dot></span><div data-phone-keys></div></div>`;
    const scene = document.querySelector<HTMLElement>(SCENE_SELECTOR)!;
    const sticky = document.querySelector<HTMLElement>(STICKY_SELECTOR)!;
    const stillSticky = sticky.innerHTML;
    const fake = fakeClockEnvironment();
    const loadGsap = vi.fn();
    const report = vi.fn();
    const desktop = vi.fn();
    let notify = () => {};
    let mode: SceneMode = 'motion';
    const runtime = createSceneRuntime({
      root: document.documentElement,
      scenes: [scene],
      loaders: new Map([
        [
          '04-creators',
          async () => ({ default: desktop, phone: creatorsPhone }),
        ],
      ]),
      readMode: () => mode,
      readLayout: () => 'phone',
      watchMode: (onChange) => {
        notify = onChange;
      },
      loadGsap,
      clockEnvironment: fake.environment,
      report,
    });
    await runtime.apply();
    const video = sticky.querySelector<HTMLVideoElement>(
      '[data-phone-feed-main] video',
    )!;
    return {
      document,
      scene,
      sticky,
      stillSticky,
      fake,
      loadGsap,
      report,
      desktop,
      video,
      cued: () => video.hasAttribute(SCENE_CUE_ATTRIBUTE),
      pause: () =>
        document.querySelector<HTMLButtonElement>(
          '[data-phone-keys] .pause-key',
        )!,
      async toStatic() {
        mode = 'static';
        notify();
        await new Promise((resolve) => setTimeout(resolve, 0));
      },
    };
  }

  it('外层一个屏高（phone="clock"）；手机上不加载 GSAP，不跑跟着滚动的那一套', async () => {
    const page = await openPhone();

    expect(page.scene.getAttribute('data-scene-phone')).toBe('clock');
    expect(page.report).not.toHaveBeenCalled();
    expect(page.loadGsap).not.toHaveBeenCalled();
    expect(page.desktop).not.toHaveBeenCalled();
  });

  it('这一屏六成进了视口才播，离开就停；看不见页面也停', async () => {
    const page = await openPhone();
    expect(page.cued()).toBe(false);

    page.fake.showRatio(0.5);
    expect(page.cued()).toBe(false);
    page.fake.showRatio(0.6);
    expect(page.cued()).toBe(true);
    page.fake.showRatio(0);
    expect(page.cued()).toBe(false);
    page.fake.showRatio(1);
    page.fake.setPageVisible(false);
    expect(page.cued()).toBe(false);
  });

  it('暂停键在整页一个的圆点旁边，停的是中间那条视频；再按接着播', async () => {
    const page = await openPhone();
    page.fake.showRatio(1);
    const pause = page.pause();

    expect(pause.getAttribute('aria-label')).toBe(CREATORS_PAUSE_LABEL);
    pause.click();
    expect(page.cued()).toBe(false);
    expect(pause.getAttribute('aria-label')).toBe(CREATORS_RESUME_LABEL);
    pause.click();
    expect(page.cued()).toBe(true);
  });

  it('退回静态帧：视频交还给 ExampleVideo 自己的规则，暂停键拿掉', async () => {
    const page = await openPhone();
    page.fake.showRatio(1);

    await page.toStatic();

    expect(page.cued()).toBe(false);
    expect(page.sticky.innerHTML).toBe(page.stillSticky);
    expect(page.document.querySelectorAll('.pause-key')).toHaveLength(0);
  });
});
