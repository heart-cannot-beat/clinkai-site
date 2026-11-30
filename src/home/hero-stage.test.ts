import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sound } from '../scenes/sound';
import HeroScreen from './HeroScreen.astro';
import { legendProgress, STILL_POSE, stackTransform } from './hero-motion';
import { type HeroStage, mountHero } from './hero-stage';

// 首屏动效的画面（M-02）：把真的 HeroScreen 放进假的页面，拨进度、画帧，看画面上的东西。
// 公式在 hero-motion.test.ts；真的滚动和录屏在 PR 里。

let html = '';

beforeAll(async () => {
  const container = await AstroContainer.create();
  html = await container.renderToString(HeroScreen);
});

function fakeSound() {
  const clinks: number[][] = [];
  const sound: Sound = {
    on: false,
    set: async () => false,
    clink: (...args: number[]) => {
      clinks.push(args);
    },
    subscribe: () => () => {},
  };
  return { sound, clinks };
}

let document: Document;
let sticky: HTMLElement;
let stage: HeroStage;
let clinks: number[][];
let scrolledTo: number[];

const $ = <T extends Element = HTMLElement>(selector: string) =>
  sticky.querySelector<T>(selector)!;
const $$ = <T extends Element = HTMLElement>(selector: string) => [
  ...sticky.querySelectorAll<T>(selector),
];
const rowState = () =>
  $$('[data-hero-row]').map((row) => row.dataset.state ?? '-');
const word = () => $('.hero-word-roll').textContent;
const counter = () => $('.hero-count');

beforeEach(() => {
  document = new Window().document as unknown as Document;
  document.body.innerHTML = html;
  sticky = document.querySelector<HTMLElement>('[data-scene-sticky]')!;
  const fake = fakeSound();
  clinks = fake.clinks;
  scrolledTo = [];
  stage = mountHero(sticky, {
    sound: fake.sound,
    now: 0,
    scrollTo: (progress) => scrolledTo.push(progress),
  });
  stage.setProgress(0);
});

describe('挂上去：补上动效才有的东西', () => {
  it('左下角换成真的声音开关，默认没按下', () => {
    const toggle = $('button.sound-toggle');

    expect(toggle.getAttribute('aria-label')).toBe('开启声音');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect($('[data-sound-dot]').hidden).toBe(true);
  });

  it('图例每一行的编号和名字包进按钮，细线留在按钮外面', () => {
    const buttons = $$('[data-hero-row] > button');

    expect(buttons.map((button) => button.textContent)).toEqual([
      '06结论',
      '05内容',
      '04达人',
      '03广告',
      '02品牌',
      '01策略',
    ]);
    for (const button of buttons) {
      expect(button.getAttribute('type')).toBe('button');
      expect(button.querySelector('[data-hero-line]')).toBeNull();
    }
  });

  it('点图例某一行，滚到那一层那一段的正中间', () => {
    const strategy = $$('[data-hero-row] > button')[5]!;

    strategy.click();

    expect(scrolledTo).toEqual([legendProgress(0)]);
  });

  it('第三行大字：读屏读到的还是 LAYER.，看到的那一份对读屏隐藏', () => {
    // 一级标题去掉对读屏隐藏的部分，和静态帧的一级标题一样
    const spoken = (root: ParentNode) => {
      const h1 = root.querySelector('h1')!.cloneNode(true) as HTMLElement;
      for (const hidden of h1.querySelectorAll('[aria-hidden="true"]')) {
        hidden.remove();
      }
      return h1.textContent;
    };
    const still = new Window().document as unknown as Document;
    still.body.innerHTML = html;

    expect(spoken(sticky)).toBe(spoken(still));
    expect($('.hero-word-spoken').textContent).toBe('LAYER.');
    expect($('.hero-word-roll').getAttribute('aria-hidden')).toBe('true');
  });

  it('计数在 SCROLL ↓ 左边，对读屏隐藏，还没炸开时不显示', () => {
    expect(counter().parentElement).toBe($('[data-scroll-hint]'));
    expect(counter().getAttribute('aria-hidden')).toBe('true');
    expect(counter().hidden).toBe(true);
  });
});

describe('跟着进度换层', () => {
  it('进度 0：没有哪一层亮，细线淡出，大字是 LAYER.', () => {
    expect(rowState()).toEqual(['-', '-', '-', '-', '-', '-']);
    expect($('[data-hero-legend]').dataset.lines).toBe('off');
    expect(word()).toBe('LAYER.');
  });

  it('六层依次抽出来：图例那一行变实，其余变淡；大字换成英文名；计数 01 到 06', () => {
    const names = [
      'STRATEGY.',
      'BRAND.',
      'ADS.',
      'CREATORS.',
      'CONTENT.',
      'RESULTS.',
    ];
    for (let layer = 0; layer < 6; layer++) {
      stage.setProgress(legendProgress(layer));

      // 图例从上往下是 06 到 01
      const expected = ['off', 'off', 'off', 'off', 'off', 'off'];
      expected[5 - layer] = 'on';
      expect(rowState(), `第 ${layer + 1} 层`).toEqual(expected);
      expect($('[data-hero-legend]').dataset.lines).toBe('on');
      expect(word()).toBe(names[layer]);
      expect(counter().hidden).toBe(false);
      expect(counter().textContent).toBe(`0${layer + 1} / 06`);
    }
  });

  it('当前那一行的按钮标着 aria-current', () => {
    stage.setProgress(legendProgress(3));

    const current = $$('[data-hero-row] > button[aria-current]');
    expect(current).toHaveLength(1);
    expect(current[0]!.getAttribute('aria-current')).toBe('step');
    expect(current[0]!.textContent).toContain('达人');
  });

  it('滚到底：合成一块，大字回到 LAYER.，计数和细线都收起来', () => {
    stage.setProgress(0.5);
    stage.setProgress(1);

    expect(rowState()).toEqual(['-', '-', '-', '-', '-', '-']);
    expect($('[data-hero-legend]').dataset.lines).toBe('off');
    expect(word()).toBe('LAYER.');
    expect(counter().hidden).toBe(true);
  });

  it('往回滚能原样倒回去', () => {
    const snapshot = () => sticky.innerHTML;
    stage.setProgress(legendProgress(2));
    const atAds = snapshot();

    stage.setProgress(1);
    stage.setProgress(legendProgress(4));
    stage.setProgress(legendProgress(2));

    expect(snapshot()).toBe(atAds);
  });
});

describe('声音（开着时）', () => {
  it('换层响一声，音高随层升高；合成一块时六声连着响；同一层里滚动不响', () => {
    stage.setProgress(legendProgress(0));
    stage.setProgress(legendProgress(0) + 0.01);
    stage.setProgress(legendProgress(1));
    expect(clinks).toEqual([
      [1, 0.32],
      [9 / 8, 0.32],
    ]);

    clinks.length = 0;
    stage.setProgress(0.95);
    expect(clinks).toHaveLength(6);
  });

  it('挂上去那一下按当前进度摆好，不响', () => {
    expect(clinks).toEqual([]);
  });

  it('进场：每块板落位时响一声，从下往上', () => {
    for (let now = 0; now <= 2000; now += 16) stage.frame(now);

    expect(clinks.map(([pitch]) => pitch)).toEqual([
      1,
      9 / 8,
      5 / 4,
      3 / 2,
      5 / 3,
      2,
    ]);
  });

  it('进场再播一遍，就再响一遍', () => {
    for (let now = 0; now <= 2000; now += 16) stage.frame(now);
    stage.replayIntro(2000);
    for (let now = 2000; now <= 4000; now += 16) stage.frame(now);

    expect(clinks).toHaveLength(12);
  });
});

describe('逐帧画', () => {
  const slabs = () => $$('[data-hero-slab]');

  it('进场之前六块板都看不见，落定以后完全不透明', () => {
    stage.frame(0);
    expect(slabs().map((slab) => slab.style.opacity)).toEqual([
      '0',
      '0',
      '0',
      '0',
      '0',
      '0',
    ]);

    for (let now = 0; now <= 3000; now += 16) stage.frame(now);
    expect(slabs().map((slab) => slab.style.opacity)).toEqual([
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
  });

  it('炸开时，整摞的样子和静态帧一样（没有鼠标、还没开始摆）', () => {
    stage.setProgress(0.0999);
    stage.frame(0);

    expect($('[data-hero-stack]').style.transform).toBe(
      stackTransform(STILL_POSE),
    );
  });

  it('被抽出来的那一块往外挪、放大；其余几块变灰一点', () => {
    stage.setProgress(legendProgress(2));
    stage.frame(5000);

    const pulled = slabs()[2]!;
    expect(pulled.style.transform).toMatch(/scale\(1\.14\)$/);
    expect(pulled.style.filter).toBe('');
    expect(slabs()[0]!.style.filter).toContain('saturate');
  });

  it('跟随：进度跳了以后一帧走一点，不是一下子到位', () => {
    stage.setProgress(0.0999);
    stage.frame(5000);
    stage.setProgress(1);
    stage.frame(5016);

    expect($('[data-hero-stack]').style.transform).not.toMatch(
      /rotateX\(0deg\)/,
    );
    for (let now = 5016; now <= 9000; now += 16) stage.frame(now);
    expect($('[data-hero-stack]').style.transform).toMatch(/rotateX\(0deg\)/);
  });

  it('鼠标视差：鼠标挪到右下角，整摞跟着偏一点', () => {
    stage.setProgress(0.5);
    stage.frame(0);
    const before = $('[data-hero-stack]').style.transform;

    stage.setPointer(1, 1);
    for (let now = 0; now <= 3000; now += 16) stage.frame(now);

    expect($('[data-hero-stack]').style.transform).not.toBe(before);
  });
});

describe('拆下来', () => {
  it('转过、换过、画过以后拆下来：HTML 和挂上去之前一字不差', () => {
    const fresh = new Window().document as unknown as Document;
    fresh.body.innerHTML = html;
    const still = fresh.querySelector('[data-scene-sticky]')!.innerHTML;

    stage.setPointer(0.3, -0.2);
    for (const progress of [0.05, legendProgress(1), legendProgress(4), 1]) {
      stage.setProgress(progress);
      for (let now = 0; now <= 1000; now += 50) stage.frame(now);
    }
    stage.destroy();

    expect(sticky.innerHTML).toBe(still);
  });

  it('拆下来以后，图例按钮也就没了：点不到', () => {
    stage.destroy();

    expect(sticky.querySelectorAll('button.hero-legend-button')).toHaveLength(
      0,
    );
    expect(sticky.querySelectorAll('button.sound-toggle')).toHaveLength(0);
  });
});

describe('画面不全时报错，不悄悄挂一半', () => {
  it('少了图例', () => {
    const page = new Window().document as unknown as Document;
    page.body.innerHTML = html;
    page.querySelector('[data-hero-legend]')!.remove();

    expect(() =>
      mountHero(page.querySelector('[data-scene-sticky]')!, {
        sound: fakeSound().sound,
        now: 0,
        scrollTo: vi.fn(),
      }),
    ).toThrow('data-hero-legend');
  });
});
