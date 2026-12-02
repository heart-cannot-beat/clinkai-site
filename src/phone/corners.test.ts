// 手机上整页一个的角落部件：圆点的颜色跟着底下那一屏，暂停键只露出圆点底下那一屏的（P-02）。
import { Window } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import { createSound } from '../scenes/sound';
import {
  connectPhoneCorners,
  DOT_CENTER_FROM_BOTTOM,
  phoneCorners,
  screenAt,
} from './corners';

describe('圆点底下是哪一屏', () => {
  const screens = [
    { name: 'hero', top: -844, bottom: 0 },
    { name: 'wall', top: 0, bottom: 844 },
    { name: 'creators', top: 844, bottom: 1688 },
  ];

  it('落在哪一屏的上下边之间就是哪一屏（上边算，下边不算）', () => {
    expect(screenAt(screens, 802)?.name).toBe('wall');
    expect(screenAt(screens, 0)?.name).toBe('wall');
    expect(screenAt(screens, 844)?.name).toBe('creators');
  });

  it('哪一屏都不是：null', () => {
    expect(screenAt(screens, 5000)).toBeNull();
  });

  it('叠着时取后面那一屏（场景的固定层，后排盖在前排上）', () => {
    expect(
      screenAt(
        [
          { name: 'a', top: 0, bottom: 844 },
          { name: 'b', top: 400, bottom: 1244 },
        ],
        802,
      )?.name,
    ).toBe('b');
  });

  it('圆点的中心离窗口底边 42：稿子里 bottom 37、10px 高', () => {
    expect(DOT_CENTER_FROM_BOTTOM).toBe(37 + 10 / 2);
  });
});

function setup() {
  const window = new Window({ innerWidth: 390, innerHeight: 844 });
  const document = window.document;
  document.body.innerHTML = `
    <section data-screen="hero" data-screen-tone="ink" id="hero"></section>
    <section data-screen="creators" data-screen-tone="paper" id="creators"></section>
    <div data-phone-corners data-tone="ink">
      <span data-phone-dot></span>
      <div data-phone-keys></div>
    </div>`;
  const boxes: Record<string, { top: number; bottom: number }> = {
    hero: { top: 0, bottom: 844 },
    creators: { top: 844, bottom: 1688 },
  };
  for (const id of Object.keys(boxes)) {
    const element = document.getElementById(id) as unknown as HTMLElement;
    element.getBoundingClientRect = () =>
      ({ ...boxes[id], left: 0, right: 390, width: 390 }) as DOMRect;
  }
  const shell = document.querySelector(
    '[data-phone-corners]',
  ) as unknown as HTMLElement;
  return {
    document,
    shell,
    corners: connectPhoneCorners(shell),
    scrollTo(y: number) {
      boxes.hero = { top: -y, bottom: 844 - y };
      boxes.creators = { top: 844 - y, bottom: 1688 - y };
    },
  };
}

describe('整页一个的角落部件', () => {
  it('深色屏到了圆点底下，圆点换成纸色；离开就换回墨色', () => {
    const page = setup();
    expect(page.shell.dataset.tone).toBe('ink');

    page.scrollTo(100);
    page.corners.update();
    expect(page.shell.dataset.tone).toBe('paper');

    page.scrollTo(0);
    page.corners.update();
    expect(page.shell.dataset.tone).toBe('ink');
  });

  it('暂停键只露出圆点底下那一屏的；拿掉以后不在页面上', () => {
    const page = setup();
    const hero = page.document.getElementById('hero')!;
    const creators = page.document.getElementById('creators')!;
    const target = () => {
      let paused = false;
      return {
        get paused() {
          return paused;
        },
        pause: () => void (paused = true),
        resume: () => void (paused = false),
      };
    };
    const labels = { pause: '暂停', resume: '接着播' };
    const removeHero = page.corners.addPauseKey(
      hero as unknown as Element,
      target(),
      labels,
    );
    page.corners.addPauseKey(creators as unknown as Element, target(), labels);
    const keys = () =>
      [
        ...page.document.querySelectorAll('.pause-key'),
      ] as unknown as HTMLElement[];

    expect(keys().map((key) => key.hidden)).toEqual([false, true]);

    page.scrollTo(400);
    page.corners.update();
    expect(keys().map((key) => key.hidden)).toEqual([true, false]);

    removeHero();
    expect(keys()).toHaveLength(1);
  });

  it('暂停键按下去停住，名称跟着换', () => {
    const page = setup();
    const pause = vi.fn();
    page.corners.addPauseKey(
      page.document.getElementById('hero') as unknown as Element,
      { paused: false, pause, resume: vi.fn() },
      { pause: '暂停', resume: '接着播' },
    );
    const key = page.document.querySelector(
      '.pause-key',
    ) as unknown as HTMLElement;

    expect(key.getAttribute('aria-label')).toBe('暂停');
    key.click();
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('声音开关几屏都要也只放一个；都拿掉以后圆点放回来', () => {
    const page = setup();
    const sound = createSound(() => {
      throw new Error('测试里不出声');
    });

    const first = page.corners.addSoundToggle(sound, '开启声音');
    const second = page.corners.addSoundToggle(sound, '开启声音');
    const toggles = () => page.document.querySelectorAll('.sound-toggle');

    expect(toggles()).toHaveLength(1);
    expect(page.corners.dot.hidden).toBe(true);

    first();
    expect(toggles()).toHaveLength(1);
    second();
    expect(toggles()).toHaveLength(0);
    expect(page.corners.dot.hidden).toBe(false);
  });

  it('phoneCorners：页面上有就接上（同一个），没有是 null', () => {
    const page = setup();
    expect(phoneCorners(page.document as unknown as Document)).toBe(
      page.corners,
    );

    const empty = new Window().document;
    expect(phoneCorners(empty as unknown as Document)).toBeNull();
  });
});
