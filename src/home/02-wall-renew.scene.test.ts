import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import designRounds from '../../design/wall/rounds.json';
import { SOUND_TOGGLE_LABEL } from '../data/site';
import {
  RENEW_PAUSE_LABEL,
  RENEW_RESUME_LABEL,
  RENEW_ROUNDS_CAPTION,
} from '../data/wall';
import type { SceneLayout, SceneMode } from '../scenes/mode';
import {
  createSceneRuntime,
  SCENE_READY_ATTRIBUTE,
  SCENE_SELECTOR,
  STICKY_SELECTOR,
} from '../scenes/runtime';
import {
  fakeClockEnvironment,
  withoutSoundToggle,
} from '../scenes/test-helpers';
import { phoneWall, versionWall } from '../wall';
import type { DesignRounds } from '../wall/renew';
import wallRenewScene from './02-wall-renew.scene';
import WallRenewScreen from './WallRenewScreen.astro';
import { keyVisualStartTransform, planWallMotion } from './wall-motion';
import {
  createRenewSchedule,
  loopStart,
  planWallRenew,
} from './wall-renew-motion';

// 第 2 屏「版本墙：自己翻新」的场景模块（W-01，#54）接到骨架的运行时上：真的 WallRenewScreen，
// 钟、视口、页面可见换成假的（fakeClockEnvironment），测试自己推时间。
// 每一帧什么样和小样比对在 wall-renew-motion.test.ts；这里看页面上改得对不对、能不能原样改回去。

const rounds: DesignRounds = designRounds;
const timing = rounds.timingMs;
const plan = planWallRenew(
  versionWall.tiles,
  rounds.rounds.map((r) => r.winner),
  timing,
);
const schedule = createRenewSchedule(plan, () => -Infinity);
const ROUND_1 = schedule.roundAt(loopStart(timing))!;
const ROUND_2 = schedule.roundAt(ROUND_1.end)!;

let html = '';

beforeAll(async () => {
  const container = await AstroContainer.create();
  html = await container.renderToString(WallRenewScreen);
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 手机上整页一个的角落部件（声音开关要的那几样） */
const PHONE_CORNERS =
  '<div data-phone-corners data-tone="ink"><span data-phone-dot></span><div data-phone-keys></div></div>';

async function open({ layout = 'desktop' }: { layout?: SceneLayout } = {}) {
  const phone = layout === 'phone';
  const window = phone
    ? new Window({ width: 390, height: 844 })
    : new Window({ width: 1440, height: 900 });
  // 假浏览器不下载图：当它们都还没下载完（complete 是 false），测试用 load() 说哪一面的图到了
  Object.defineProperty(window.HTMLImageElement.prototype, 'complete', {
    get: () => false,
  });
  const document = window.document as unknown as Document;
  document.body.innerHTML = phone ? html + PHONE_CORNERS : html;
  const scene = document.querySelector<HTMLElement>(SCENE_SELECTOR)!;
  const sticky = document.querySelector<HTMLElement>(STICKY_SELECTOR)!;
  const still = document.body.innerHTML;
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
      ['02-wall-renew', async () => ({ default: wallRenewScene })],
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

  const live = sticky.querySelector<HTMLElement>(
    phone ? '[data-phone-wall-live]' : '[data-wall-live]',
  )!;
  const tiles = [...live.querySelectorAll<HTMLElement>(':scope > [data-tile]')];
  const shownFace = (tile: HTMLElement) =>
    [...tile.querySelectorAll<HTMLElement>(':scope > [data-face]')].findIndex(
      (face) => !face.hidden,
    );
  const images = (face: number) =>
    tiles.flatMap((tile) => [
      ...tile.querySelectorAll<HTMLImageElement>(`[data-face="${face}"] img`),
    ]);
  // 钟的时间在场景外面读不到：测试推了多少记一份
  let clockTime = 0;

  return {
    window,
    scene,
    sticky,
    live,
    tiles,
    still,
    stillSticky,
    fake,
    loadGsap,
    report,
    images,
    faces: () => tiles.map(shownFace),
    visible: () => tiles.filter((tile) => tile.style.visibility !== 'hidden'),
    counter: () => [
      sticky.querySelector('[data-counter-value]')!.textContent,
      sticky.querySelectorAll('[data-counter-line]')[1]!.textContent,
    ],
    badge: () =>
      sticky.querySelector<HTMLElement>(
        phone ? '[data-phone-wall-badge]' : '[data-wall-badge]',
      )!,
    document,
    pause: () => sticky.querySelector<HTMLButtonElement>('button.pause-key'),
    /** 某一面的图全部下载、解码完 */
    async load(face: number) {
      for (const image of images(face)) {
        image.dispatchEvent(new window.Event('load') as unknown as Event);
      }
      await settle();
    },
    /** 整个进了视口，钟开始走；推到这一屏自己的时间 time（每帧 10 毫秒，开始后的第一帧不算时间） */
    start(time: number) {
      fake.showRatio(1);
      fake.advance(10, 10);
      fake.advance(time, 10);
      clockTime = time;
    },
    /** 接着推到这一屏自己的时间 time */
    advanceTo(time: number) {
      fake.advance(Math.max(0, time - clockTime), 10);
      clockTime = Math.max(clockTime, time);
    },
    async switchTo(next: SceneMode) {
      mode = next;
      notify();
      await settle();
    },
  };
}

/** 开始，推到这一屏自己的时间 time */
async function startAndRun(
  page: Awaited<ReturnType<typeof open>>,
  time: number,
) {
  page.start(time);
}

describe('第 2 屏接到运行时上', () => {
  it('一个场景，名字叫 02-wall-renew，外层 1.5 个屏高，按时间自己播（clock）', () => {
    expect(html).toMatch(
      /data-scene="02-wall-renew" data-scene-clock(?: data-scene-phone="[a-z]+")? style="--scene-length: 1\.5"[\s\S]*data-scene-sticky[\s\S]*data-screen="02-wall-renew"/,
    );
  });

  it('画布在动效模式下不裁边（墙要放大盖满屏幕）', () => {
    expect(html).toMatch(
      /<section[^>]*data-screen="02-wall-renew"[^>]*data-bleed/,
    );
  });

  it('动效模式：场景建好，没出错；这一屏不要 GSAP', async () => {
    const page = await open();

    expect(page.report).not.toHaveBeenCalled();
    expect(page.loadGsap).not.toHaveBeenCalled();
    expect(page.scene.hasAttribute(SCENE_READY_ATTRIBUTE)).toBe(true);
    expect(page.tiles).toHaveLength(40);
  });
});

describe('进场', () => {
  it('还没六成进视口：停在进场开始的样子，只有母版，在屏幕正中、放大；轮数 1，「1 个版本」', async () => {
    const page = await open();
    page.fake.showRatio(0.5);
    page.fake.advance(2000);
    const mother = page.live.querySelector<HTMLElement>('[data-key-visual]')!;

    expect(page.visible()).toEqual([mother]);
    expect(mother.style.transform).toBe(
      keyVisualStartTransform(planWallMotion(versionWall.tiles)),
    );
    expect(page.counter()).toEqual(['1', '1 个版本，同一个创意 · 示例']);
  });

  it('第 2、3 轮的图一开始不下载；进场一开始（钟开始走）就改成立即加载', async () => {
    const page = await open();
    const later = [...page.images(1), ...page.images(2)];

    expect(later.length).toBeGreaterThan(40);
    expect(later.every((image) => image.loading === 'lazy')).toBe(true);
    page.fake.showRatio(0.5);
    expect(later.every((image) => image.loading === 'lazy')).toBe(true);

    page.fake.showRatio(0.6);
    expect(later.every((image) => image.loading === 'eager')).toBe(true);
    // 第 1 轮那一面照样延迟加载，和别的图一样
    expect(page.images(0).every((image) => image.loading === 'lazy')).toBe(
      true,
    );
  });

  it('飞到一半：有的在飞，计数在 1 和 40 之间；飞完墙变平，数到 40', async () => {
    const page = await open();
    await startAndRun(page, 450 + 1600);

    const count = Number.parseInt(page.counter()[1]!, 10);
    expect(page.visible().length).toBeGreaterThan(1);
    expect(page.visible().length).toBeLessThan(40);
    expect(count).toBeGreaterThan(1);
    expect(count).toBeLessThan(40);
    expect(page.live.hasAttribute('data-wall-flat')).toBe(false);

    page.advanceTo(loopStart(timing) + 100);
    expect(page.visible()).toHaveLength(40);
    expect(page.tiles.every((tile) => tile.style.transform === '')).toBe(true);
    expect(page.live.hasAttribute('data-wall-flat')).toBe(true);
    expect(page.counter()).toEqual(['1', '40 个版本，同一个创意 · 示例']);
  });
});

describe('一轮一轮翻新', () => {
  it('选出一张：其余变暗，赢家抬起来带投影，「胜出」出现在 rounds.json 写的位置', async () => {
    const page = await open();
    await page.load(1);
    await startAndRun(page, ROUND_1.pickAt + 1200);
    const winner = page.tiles[34]!;

    expect(winner.style.transform).toBe('translate(-64px, -10px) scale(1.2)');
    expect(winner.style.transformOrigin).toBe('100% 50%');
    expect(winner.style.zIndex).toBe('3');
    expect(winner.style.boxShadow).toContain('rgba(0, 0, 0, 0.6)');
    expect(winner.style.filter).toBe('');
    const others = page.tiles.filter((tile) => tile !== winner);
    expect(
      others.every(
        (tile) => tile.style.filter === 'grayscale(0.7) brightness(0.5)',
      ),
    ).toBe(true);
    expect(page.badge().style.left).toBe('1402px');
    expect(page.badge().style.top).toBe('530px');
    expect(page.badge().style.opacity).toBe('1.000');
    expect(page.badge().classList.contains('ink')).toBe(false);
  });

  it('翻新：轮数加一、第二行换成「每一轮的结果……」；翻完全是第 2 轮，赢家落回原位', async () => {
    const page = await open();
    await page.load(1);
    await startAndRun(page, ROUND_1.waveAt + 700);

    expect(page.counter()).toEqual(['2', RENEW_ROUNDS_CAPTION]);
    const faces = page.faces();
    expect(faces.filter((face) => face === 1).length).toBeGreaterThan(0);
    expect(faces.filter((face) => face === 0).length).toBeGreaterThan(1);
    expect(
      page.tiles.some((tile) =>
        tile.style.transform.startsWith('perspective(1000px) rotateY('),
      ),
    ).toBe(true);

    page.advanceTo(ROUND_1.end + 10);
    expect(page.faces()).toEqual(page.tiles.map(() => 1));
    expect(
      page.tiles.every(
        (tile) => tile.style.transform === '' && tile.style.filter === '',
      ),
    ).toBe(true);
    expect(page.badge().style.opacity).toBe('0');
  });

  it('第 2 轮的赢家是浅色底：「胜出」用墨色底', async () => {
    const page = await open();
    await page.load(1);
    await page.load(2);
    await startAndRun(page, ROUND_2.pickAt + 1200);

    expect(page.badge().classList.contains('ink')).toBe(true);
    expect(page.badge().style.left).toBe('499px');
  });

  it('要翻成的那一面的图还没到：这一格先不翻，赢家一直抬着；到了再翻', async () => {
    const page = await open();
    await startAndRun(page, ROUND_1.waveAt + 3000);

    // 没有图的面（纯色块）照常翻了，有图的都在等
    const faces = page.faces();
    expect(faces.filter((face) => face === 1).length).toBeGreaterThan(0);
    expect(faces.filter((face) => face === 0).length).toBeGreaterThan(20);
    expect(page.tiles[34]!.style.transform).toBe(
      'translate(-64px, -10px) scale(1.2)',
    );

    await page.load(1);
    page.advanceTo(ROUND_1.waveAt + 3000 + timing.turn + 10);
    expect(page.faces()).toEqual(
      page.tiles.map((_, index) => (index === 34 ? 0 : 1)),
    );
  });
});

describe('暂停', () => {
  it('暂停键一直看得见，放在左下角计数块的右上角（#70：圆点右边是计数块的大数字）；名称照 copy.md，进 Tab 顺序', async () => {
    const page = await open();
    const pause = page.pause()!;

    expect(pause).not.toBeNull();
    expect(pause.type).toBe('button');
    expect(pause.parentElement?.className).toContain('counter-block');
    expect(pause.dataset.place).toBe('inside');
    expect(pause.getAttribute('aria-label')).toBe(RENEW_PAUSE_LABEL);
    expect(pause.getAttribute('tabindex')).toBeNull();
    expect(pause.getAttribute('aria-hidden')).toBeNull();
  });

  it('按下：画面停在这一帧，名称换成「继续播放」；再按接着播', async () => {
    const page = await open();
    await page.load(1);
    await startAndRun(page, ROUND_1.waveAt + 500);
    const snapshot = () => page.tiles.map((tile) => tile.getAttribute('style'));
    const frozen = snapshot();

    page.pause()!.click();
    expect(page.pause()!.getAttribute('aria-label')).toBe(RENEW_RESUME_LABEL);
    page.fake.advance(3000);
    expect(snapshot()).toEqual(frozen);

    page.pause()!.click();
    expect(page.pause()!.getAttribute('aria-label')).toBe(RENEW_PAUSE_LABEL);
    page.fake.advance(300);
    expect(snapshot()).not.toEqual(frozen);
  });
});

describe('退回静态帧', () => {
  it('环境变了（比如开了「减少动态效果」）：HTML 和静态帧一字不差', async () => {
    const page = await open();
    await page.load(1);
    await startAndRun(page, ROUND_1.waveAt + 700);

    await page.switchTo('static');

    expect(page.report).not.toHaveBeenCalled();
    expect(page.scene.ownerDocument.body.innerHTML).toBe(page.still);
  });

  it('动效模式下除了声音开关和暂停按钮，墙之外的部分和静态帧一样', async () => {
    const page = await open();
    const copy = page.sticky.cloneNode(true) as HTMLElement;
    for (const wall of copy.querySelectorAll(
      '[data-wall-live], [data-wall-badge]',
    )) {
      wall.remove();
    }
    const still = new page.window.DOMParser().parseFromString(
      `<div>${page.stillSticky}</div>`,
      'text/html',
    ).body.firstElementChild as unknown as HTMLElement;
    for (const wall of still.querySelectorAll(
      '[data-wall-live], [data-wall-badge]',
    )) {
      wall.remove();
    }
    // 计数块的数字和第二行由场景模块换，不比
    for (const root of [copy, still]) {
      root.querySelector('[data-counter-value]')!.textContent = '';
      root.querySelectorAll('[data-counter-line]')[1]!.textContent = '';
    }

    expect(withoutSoundToggle(copy)).toBe(withoutSoundToggle(still));
  });
});

describe('声音开关（M-10）', () => {
  it('左下角圆点换成全站同一个声音开关：重复出现的那几个之一，对读屏隐藏、不进 Tab 顺序', async () => {
    const page = await open();
    const toggles = page.sticky.querySelectorAll<HTMLElement>(
      'button.sound-toggle',
    );

    expect(toggles).toHaveLength(1);
    expect(toggles[0]!.getAttribute('aria-label')).toBe(SOUND_TOGGLE_LABEL);
    expect(toggles[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(toggles[0]!.getAttribute('tabindex')).toBe('-1');
  });
});

describe('手机（P-02）：同一个场景，换手机那面墙', () => {
  /** 手机这面墙里第几格是桌面的第 index 格 */
  const at = (index: number) =>
    phoneWall.tiles.findIndex((tile) => tile.index === index);

  it('用的是手机那面墙（27 格，每格三面）；声音开关在整页一个的圆点上，暂停键照旧在计数块里', async () => {
    const page = await open({ layout: 'phone' });

    expect(page.report).not.toHaveBeenCalled();
    expect(page.tiles).toHaveLength(27);
    expect(
      page.document.querySelector('[data-phone-corners] .sound-toggle'),
    ).not.toBeNull();
    expect(page.pause()?.closest('section')).not.toBeNull();
  });

  it('选出一张：第 1 轮的赢家（桌面第 34 格）原地放大 1.12 倍，不挪位置；「胜出」的右上角在它右上角里面 10px', async () => {
    const page = await open({ layout: 'phone' });
    await page.load(1);
    page.start(ROUND_1.pickAt + 1200);
    const winner = page.tiles[at(34)]!;

    expect(winner.style.transform).toBe('translate(0px, 0px) scale(1.12)');
    expect(winner.style.transformOrigin).toBe('50% 50%');
    expect(winner.style.boxShadow).toBe('0 24px 56px rgba(0, 0, 0, 0.6)');
    // 那一帧里是 right 82、top 436：右上角那一点在 390 − 82 = 308
    expect(page.badge().style.left).toBe('308px');
    expect(page.badge().style.top).toBe('436px');
    expect(page.badge().style.opacity).toBe('1.000');
  });

  it('翻新：轮数加一；翻的时候透视是 700（和手机静态帧一样）', async () => {
    const page = await open({ layout: 'phone' });
    await page.load(1);
    page.start(ROUND_1.waveAt + 700);

    expect(page.counter()).toEqual(['2', RENEW_ROUNDS_CAPTION]);
    const turning = page.tiles.filter((tile) =>
      tile.style.transform.startsWith('perspective('),
    );
    expect(turning.length).toBeGreaterThan(0);
    for (const tile of turning) {
      expect(tile.style.transform).toMatch(/^perspective\(700px\)/);
    }
  });

  it('进场一开始只有母版（桌面第 15 格），在画面正中：飞出来的那些从它背后出来', async () => {
    const page = await open({ layout: 'phone' });
    page.start(10);

    expect(page.visible()).toEqual([page.tiles[at(15)]]);
  });

  it('退回静态帧：手机那面墙原样放回，开关和暂停键拿掉', async () => {
    const page = await open({ layout: 'phone' });
    await page.load(1);
    page.start(ROUND_1.waveAt + 1500);

    await page.switchTo('static');

    const still = page.document.createElement('div');
    still.innerHTML = page.stillSticky;
    const now = page.document.createElement('div');
    now.innerHTML = page.sticky.innerHTML;
    expect(now.isEqualNode(still)).toBe(true);
    expect(
      page.document.querySelectorAll('.sound-toggle, .pause-key'),
    ).toHaveLength(0);
  });
});
