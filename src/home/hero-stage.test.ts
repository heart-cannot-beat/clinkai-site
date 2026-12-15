import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HERO_PAUSE_LABEL, HERO_RESUME_LABEL } from '../data/hero';
import type { Sound } from '../scenes/sound';
import HeroScreen from './HeroScreen.astro';
import {
  legendProgress,
  platePose,
  plateTransform,
  pullAt,
  STILL_POSE,
  stackTransform,
} from './hero-motion';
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

  it('图例照小样从上往下 01 到 06，每一行的编号和名字包进按钮', () => {
    const buttons = $$('[data-hero-row] > button');

    expect(buttons.map((button) => button.textContent)).toEqual([
      '01策略',
      '02品牌',
      '03广告',
      '04达人',
      '05内容',
      '06结论',
    ]);
    for (const button of buttons) {
      expect(button.getAttribute('type')).toBe('button');
    }
  });

  it('点图例某一行，滚到那一层那一段的正中间', () => {
    const strategy = $$('[data-hero-row] > button')[0]!;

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
  it('进度 0：没有哪一层亮，大字是 LAYER.', () => {
    expect(rowState()).toEqual(['-', '-', '-', '-', '-', '-']);
    expect(word()).toBe('LAYER.');
  });

  it('六层依次抽出来：图例那一行变成墨色，其余不变；大字换成英文名；计数 01 到 06', () => {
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

      // 图例从上往下是 01 到 06
      const expected = ['off', 'off', 'off', 'off', 'off', 'off'];
      expected[layer] = 'on';
      expect(rowState(), `第 ${layer + 1} 层`).toEqual(expected);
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

  it('滚到底：合成一块，大字回到 LAYER.，计数收起来', () => {
    stage.setProgress(0.5);
    stage.setProgress(1);

    expect(rowState()).toEqual(['-', '-', '-', '-', '-', '-']);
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

  it('进场不响：板和黑点不落下来，也就没有落地那几声（#66）', () => {
    for (let now = 0; now <= 3000; now += 16) stage.frame(now);

    expect(clinks).toEqual([]);
  });

  it('没有「进场再播一遍」：打开声音不重播（#66）', () => {
    expect('replayIntro' in stage).toBe(false);
  });
});

describe('逐帧画', () => {
  const slabs = () => $$('[data-hero-slab]');

  it('进场不飞下来（#66）：第一帧每块板和黑点已经在原位，整摞连同黑点一起 0.4 秒淡入', () => {
    const ball = $('[data-hero-ball]');
    const fade = $('[data-hero-fade]');

    // 淡入的是套在整摞外面的那一层，不是每块板：半透明的板叠在一起会透出底下几块
    expect($('[data-hero-stack]').parentElement).toBe(fade);
    stage.frame(0);
    const plates = slabs().map((slab) => slab.style.transform);
    const dot = ball.style.transform;
    expect(fade.style.opacity).toBe('0');

    stage.frame(200);
    expect(fade.style.opacity).toBe('0.5');

    for (let now = 200; now <= 3000; now += 16) stage.frame(now);
    expect(fade.style.opacity).toBe('');
    expect([...slabs(), ball].map((element) => element.style.opacity)).toEqual(
      Array(7).fill(''),
    );
    // 淡入前后位置一样：没有从上方落下来的那一段
    expect(slabs().map((slab) => slab.style.transform)).toEqual(plates);
    expect(ball.style.transform).toBe(dot);
  });

  it('炸开时，整摞是静态帧的样子再多转 −8 度（F-02 随滚动慢慢转的起点；没有鼠标、还没开始摆）', () => {
    stage.setProgress(0.0999);
    stage.frame(0);

    expect($('[data-hero-stack]').style.transform).toBe(
      stackTransform({ ...STILL_POSE, rotateZ: STILL_POSE.rotateZ - 8 }),
    );
  });

  it('当前这一层往外挪、放大，到哪按 F-02 的公式（一段正中间是 0.925）；其余几块收着、变灰一点', () => {
    stage.setProgress(legendProgress(2));
    stage.frame(5000);

    const pulled = slabs()[2]!;
    expect(pulled.style.transform).toBe(
      plateTransform(
        platePose(2, STILL_POSE.gap, pullAt(legendProgress(2), 2)),
      ),
    );
    expect(pulled.style.transform).toMatch(/scale\(1\.13\)$/);
    expect(pulled.style.filter).toBe('');
    expect(slabs()[1]!.style.transform).toBe(
      plateTransform(platePose(1, STILL_POSE.gap, 0)),
    );
    expect(slabs()[0]!.style.filter).toContain('saturate');
  });

  it('板跟着滚动走（F-02）：同一层里往下滚，当前那块也在挪；分界线前后，前一块推回、后一块抽出同时进行', () => {
    const settle = (progress: number, from: number) => {
      stage.setProgress(progress);
      for (let now = from; now <= from + 3000; now += 1000 / 60) {
        stage.frame(now);
      }
      return slabs().map((slab) => slab.style.transform);
    };
    const segment = legendProgress(1) - legendProgress(0);

    // 同一层（第 3 层）里滚一小步：大字、计数不变，板在挪
    const before = settle(legendProgress(2) - segment / 8, 0);
    const word = $('.hero-word-roll').textContent;
    const after = settle(legendProgress(2), 4000);
    expect($('.hero-word-roll').textContent).toBe(word);
    expect(after[2]).not.toBe(before[2]);

    // 跨过第 3、4 层的分界线：两块都在动
    const boundary = legendProgress(2) + segment / 2;
    const early = settle(boundary - segment / 8, 8000);
    const late = settle(boundary + segment / 8, 12_000);
    expect(late[2]).not.toBe(early[2]);
    expect(late[3]).not.toBe(early[3]);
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

describe('板上一直在动的东西（#62）', () => {
  const slabs = () => $$('[data-hero-slab]');
  /** 从 from 毫秒一帧一帧画到 to 毫秒（60 帧） */
  const play = (from: number, to: number) => {
    for (let now = from; now <= to; now += 1000 / 60) stage.frame(now);
  };
  const opacities = (images: HTMLElement[]) =>
    images.map((image) => image.style.opacity);
  const cycle = (slab: HTMLElement) => [
    slab.querySelector<HTMLElement>('img.slab-image')!,
    ...slab.querySelectorAll<HTMLElement>('img[data-hero-cycle]'),
  ];

  it('静态帧里没有：模板里的东西不在页面上，也不下载', () => {
    const still = new Window().document as unknown as Document;
    still.body.innerHTML = html;
    const page = still.querySelector('[data-scene-sticky]')!;

    for (const selector of [
      '.live',
      '[data-hero-ball]',
      '.legend-note',
      'img[data-hero-cycle]',
    ]) {
      expect(page.querySelectorAll(selector), selector).toHaveLength(0);
    }
    expect(page.querySelector('template[data-hero-live]')).not.toBeNull();
  });

  it('挂上去：各放到自己那块板上、整摞上、图例那一行里', () => {
    const [strategy, , ads, creators, content, results] = slabs();

    expect($('[data-hero-stack]').dataset.heroAlive).toBe('');
    expect(strategy!.querySelectorAll('.live-line')).toHaveLength(4);
    expect(
      [...strategy!.querySelectorAll('.live-tags span')].map(
        (tag) => tag.textContent,
      ),
    ).toEqual(['定位', '人群', '渠道', '节奏', '市场']);
    expect(ads!.querySelectorAll('img[data-hero-cycle]')).toHaveLength(3);
    expect(creators!.querySelectorAll('[data-hero-reel]')).toHaveLength(4);
    expect(creators!.querySelectorAll('img[data-hero-cycle]')).toHaveLength(3);
    expect(creators!.querySelectorAll('img[data-hero-avatar]')).toHaveLength(4);
    expect(creators!.querySelectorAll('[data-hero-story] b')).toHaveLength(4);
    expect(content!.querySelectorAll('img[data-hero-tile]')).toHaveLength(4);
    expect(results!.querySelector('.live-trend polyline')).not.toBeNull();
    expect($('[data-hero-stack] > [data-hero-ball]')).not.toBeNull();
  });

  it('图例每一行底下有这一层的说明，放在按钮外面', () => {
    const note = (layer: number) =>
      $(`[data-hero-row="${layer}"] > .legend-note`).textContent;

    expect(note(0)).toBe('先看清市场和人群，再定目标和预算。');
    expect(note(2)).toBe('一个创意做多个版本，测完只投胜出的那版。');
    expect(note(3)).toBe('找达人、发邀约、跟进度、收作品，我们负责。');
    expect(note(5)).toBe('每一轮测出了什么，都带进下一轮。');
    expect($$('[data-hero-row] > button .legend-note')).toHaveLength(0);
  });

  it('品牌：一开始是静态帧那块（HALFMILE）；2 秒时先淡出，0.3 秒后换成下一个', () => {
    const brand = () => $('[data-hero-brand]');

    stage.frame(0);
    expect(brand().textContent).toBe('HALFMILE');
    expect(brand().style.opacity).toBe('1');

    play(0, 2100);
    expect(brand().style.opacity).toBe('0');
    expect(brand().textContent).toBe('HALFMILE');

    play(2100, 2400);
    expect(brand().textContent).toBe('FERNWELL');
    expect(brand().style.opacity).toBe('1');
    expect(slabs()[1]!.style.backgroundColor).not.toBe('');
  });

  it('广告：静态帧那张先亮着，每 2 秒换下一张，四张轮完回到第一张', () => {
    const ads = cycle(slabs()[2]!);

    stage.frame(0);
    expect(opacities(ads)).toEqual(['1', '0', '0', '0']);
    play(0, 2100);
    expect(opacities(ads)).toEqual(['0', '1', '0', '0']);
    play(2100, 8100);
    expect(opacities(ads)).toEqual(['1', '0', '0', '0']);
  });

  it('达人：每位一层，画面、头像、账号名在同一层里（第一位的画面是静态帧那张）', () => {
    const creators = slabs()[3]!;
    const reels = [
      ...creators.querySelectorAll<HTMLElement>('[data-hero-reel]'),
    ];

    expect(
      reels.map(
        (reel) => reel.querySelector('[data-hero-handle]')!.textContent,
      ),
    ).toEqual([
      '@slowpour.sunday',
      '@noor.on.the.go',
      '@kenji.runs',
      '@chargedmiles.co',
    ]);
    expect(
      reels.map(
        (reel) => reel.querySelectorAll('img[data-hero-avatar]').length,
      ),
    ).toEqual([1, 1, 1, 1]);
    expect(
      reels.map((reel) => reel.querySelectorAll('img[data-hero-cycle]').length),
    ).toEqual([0, 1, 1, 1]);
  });

  it('达人：每 2 秒往上滑一位，像刷短视频（#64）；轮完一圈接着往上滑', () => {
    const creators = slabs()[3]!;
    const reels = [
      ...creators.querySelectorAll<HTMLElement>('[data-hero-reel]'),
    ];
    const firstFrame = creators.querySelector<HTMLElement>('img.slab-image')!;
    const transforms = () => reels.map((reel) => reel.style.transform);
    const y = (element: HTMLElement) =>
      Number(/^translateY\((-?[\d.]+)%\)$/.exec(element.style.transform)![1]);

    stage.frame(0);
    expect(transforms()).toEqual([
      'translateY(0%)',
      'translateY(100%)',
      'translateY(100%)',
      'translateY(100%)',
    ]);
    expect(firstFrame.style.transform).toBe('translateY(0%)');

    // 换到一半：第二位从下沿滑上来，第一位（连同静态帧那张画面）贴着它往上滑出去
    play(0, 2300);
    expect(y(reels[1]!)).toBeGreaterThan(0);
    expect(y(reels[1]!)).toBeLessThan(100);
    expect(y(reels[0]!)).toBeCloseTo(y(reels[1]!) - 100, 2);
    expect(firstFrame.style.transform).toBe(reels[0]!.style.transform);

    play(2300, 3000);
    expect(transforms()).toEqual([
      'translateY(-100%)',
      'translateY(0%)',
      'translateY(100%)',
      'translateY(100%)',
    ]);
    // 不再淡入淡出：四张画面都不改透明度
    expect(opacities(cycle(creators))).toEqual(['', '', '', '']);

    // 轮完一圈：第一位从下沿滑上来，第四位往上滑出去
    play(3000, 8300);
    expect(y(reels[0]!)).toBeGreaterThan(0);
    expect(y(reels[0]!)).toBeLessThan(100);
    expect(y(reels[3]!)).toBeCloseTo(y(reels[0]!) - 100, 2);
    expect(firstFrame.style.transform).toBe(reels[0]!.style.transform);
  });

  it('达人：快拍的进度条照旧，前面的满、当前这段走一半、后面的空', () => {
    const bars = [
      ...slabs()[3]!.querySelectorAll<HTMLElement>('[data-hero-story] b'),
    ];

    stage.frame(0);
    play(0, 3000);
    const fills = bars.map((bar) =>
      Number(/scaleX\(([\d.]+)\)/.exec(bar.style.transform)![1]),
    );
    expect(fills[0]).toBe(1);
    expect(fills[1]).toBeCloseTo(0.5, 1);
    expect(fills.slice(2)).toEqual([0, 0]);
  });

  it('内容：四张小图每 2 秒一起挪一格（左上 → 右上 → 左下 → 右下）', () => {
    const tiles = $$('img[data-hero-tile]');

    stage.frame(0);
    expect(tiles[0]!.style.transform).toBe('translate(0px, 0px)');
    expect(tiles[3]!.style.transform).toMatch(/^translate\(calc.*calc/);
    play(0, 2100);
    expect(tiles[0]!.style.transform).toMatch(
      /^translate\(calc\(100% \+ [\d.]+px\), 0px\)$/,
    );
    expect(tiles[3]!.style.transform).toBe('translate(0px, 0px)');
  });

  it('板上的时间只在画帧时走：这一屏看不见（不画帧）时停住', () => {
    stage.frame(0);
    stage.frame(1000);
    // 隔了很久才画下一帧：只算 0.1 秒
    stage.frame(60_000);
    expect($('[data-hero-reel]').style.transform).toBe('translateY(0%)');
  });

  it('露在视口里时整摞标着 data-hero-playing，CSS 动画才走', () => {
    const stack = $('[data-hero-stack]');

    expect(stack.dataset.heroPlaying).toBeUndefined();
    stage.setPlaying(true);
    expect(stack.dataset.heroPlaying).toBe('');
    stage.setPlaying(false);
    expect(stack.dataset.heroPlaying).toBeUndefined();
  });

  it('黑点：停在最上面那块板上，原大；抽出某一层时缩成 0.6 倍', () => {
    const ball = () => $('[data-hero-ball]');

    play(0, 2500);
    expect(ball().style.transform).toMatch(/scale\(1\)$/);

    stage.setProgress(legendProgress(2));
    play(2500, 6000);
    expect(ball().style.transform).toMatch(/scale\(0\.6\)$/);
  });
});

describe('暂停键（#70）', () => {
  const pauseKey = () => $('button.pause-key');
  /** 从 from 毫秒一帧一帧画到 to 毫秒（60 帧） */
  const play = (from: number, to: number) => {
    for (let now = from; now <= to; now += 1000 / 60) stage.frame(now);
  };
  /** 一直在动的那些东西现在的样子：品牌、达人那几层、整摞的姿态 */
  const moving = () => ({
    brand: $('[data-hero-brand]').textContent,
    reels: $$('[data-hero-reel]').map((reel) => reel.style.transform),
    stack: $('[data-hero-stack]').style.transform,
  });

  it('一直看得见，在左下角圆点右边、声音开关后面；名称照 copy.md', () => {
    expect(pauseKey().previousElementSibling?.className).toBe('sound-toggle');
    expect(pauseKey().getAttribute('aria-label')).toBe(HERO_PAUSE_LABEL);
    expect(pauseKey().dataset.state).toBe('playing');
    expect(pauseKey().getAttribute('tabindex')).toBeNull();
  });

  it('按下：板上的内容、整摞的摆动和浮动、板上的 CSS 动画都停住；滚动照常；再按接着走', () => {
    const stack = $('[data-hero-stack]');
    stage.setPlaying(true);
    play(0, 1000);

    pauseKey().click();
    expect(pauseKey().getAttribute('aria-label')).toBe(HERO_RESUME_LABEL);
    expect(pauseKey().dataset.state).toBe('paused');
    expect(stack.dataset.heroPlaying).toBeUndefined();
    // 露在视口里的信号再来一次，也不会让 CSS 动画走起来
    stage.setPlaying(true);
    expect(stack.dataset.heroPlaying).toBeUndefined();

    // 停下来那一刻还在往目标跟，等它跟上
    play(1000, 4000);
    const frozen = moving();
    play(4000, 10_000);
    expect(moving()).toEqual(frozen);

    // 滚动照常：换层、计数
    stage.setProgress(legendProgress(2));
    expect($('.hero-count').textContent).toBe('03 / 06');
    stage.setProgress(0);

    pauseKey().click();
    expect(pauseKey().getAttribute('aria-label')).toBe(HERO_PAUSE_LABEL);
    expect(stack.dataset.heroPlaying).toBe('');
    play(10_000, 13_000);
    expect(moving().brand).not.toBe(frozen.brand);
  });

  it('不在视口里时 CSS 动画照样停；回来时没按暂停才走', () => {
    const stack = $('[data-hero-stack]');
    stage.setPlaying(false);
    expect(stack.dataset.heroPlaying).toBeUndefined();
    stage.setPlaying(true);
    expect(stack.dataset.heroPlaying).toBe('');
  });

  it('拆下来时拿掉', () => {
    stage.destroy();
    expect($$('button.pause-key')).toHaveLength(0);
  });
});

describe('拆下来', () => {
  it('板上的东西换过几轮以后拆下来：HTML 和挂上去之前一字不差', () => {
    const fresh = new Window().document as unknown as Document;
    fresh.body.innerHTML = html;
    const still = fresh.querySelector('[data-scene-sticky]')!.innerHTML;

    stage.setPlaying(true);
    stage.setProgress(legendProgress(3));
    for (let now = 0; now <= 7300; now += 1000 / 60) stage.frame(now);
    stage.destroy();

    expect(sticky.innerHTML).toBe(still);
  });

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

  it('少了动效版的模板', () => {
    const page = new Window().document as unknown as Document;
    page.body.innerHTML = html;
    page.querySelector('template[data-hero-live]')!.remove();

    expect(() =>
      mountHero(page.querySelector('[data-scene-sticky]')!, {
        sound: fakeSound().sound,
        now: 0,
        scrollTo: vi.fn(),
      }),
    ).toThrow('data-hero-live');
  });
});

describe('手机（P-02）：全部照桌面，只换几处', () => {
  function mountPhone() {
    const page = new Window({ width: 390, height: 844 })
      .document as unknown as Document;
    page.body.innerHTML = `${html}<div data-phone-corners data-tone="ink"><span data-phone-dot></span><div data-phone-keys></div></div>`;
    const phoneSticky = page.querySelector<HTMLElement>('[data-scene-sticky]')!;
    const stillSticky = phoneSticky.innerHTML;
    const waits: (() => void)[] = [];
    const fake = fakeSound();
    const phoneStage = mountHero(phoneSticky, {
      sound: fake.sound,
      now: 0,
      scrollTo: () => {},
      layout: 'phone',
      screenWidth: () => 390,
      wait: (_ms, done) => waits.push(done),
    });
    phoneStage.setProgress(0);
    const intro = phoneSticky.querySelector<HTMLElement>('[data-hero-intro]')!;
    const hint = phoneSticky.querySelector<HTMLElement>('[data-scroll-hint]')!;
    return {
      page,
      sticky: phoneSticky,
      stillSticky,
      stage: phoneStage,
      intro,
      hint,
      /** 淡出走完，换字 */
      fadeOut: () => waits.splice(0).forEach((done) => done()),
    };
  }

  it('声音开关、暂停键放在整页一个的圆点旁边，每屏自己的圆点不动', () => {
    const phone = mountPhone();

    expect(
      phone.page.querySelector('[data-phone-corners] .sound-toggle'),
    ).not.toBeNull();
    expect(
      phone.page
        .querySelector('[data-phone-keys] .pause-key')!
        .getAttribute('aria-label'),
    ).toBe(HERO_PAUSE_LABEL);
    expect(phone.sticky.querySelector('.sound-toggle, .pause-key')).toBeNull();
  });

  it('这一层的说明顶替「做你的海外市场部」那一行：先淡出，淡出完换字再淡入；合成一块以后换回来', () => {
    const phone = mountPhone();
    const original = phone.intro.textContent;

    phone.stage.setProgress(legendProgress(0));
    expect(phone.intro.style.opacity).toBe('0');
    expect(phone.intro.textContent).toBe(original);
    phone.fadeOut();
    expect(phone.intro.textContent).toBe('先看清市场和人群，再定目标和预算。');
    expect(phone.intro.style.opacity).toBe('1');

    phone.stage.setProgress(0.95);
    phone.fadeOut();
    expect(phone.intro.textContent).toBe(original);
  });

  it('计数出现在 SCROLL ↓ 的位置：有一层被抽出来时 SCROLL ↓ 那一块记上 data-hero-counting', () => {
    const phone = mountPhone();
    expect(phone.hint.hasAttribute('data-hero-counting')).toBe(false);

    phone.stage.setProgress(legendProgress(3));
    expect(phone.hint.hasAttribute('data-hero-counting')).toBe(true);
    expect(phone.hint.querySelector('.hero-count')!.textContent).toBe(
      '04 / 06',
    );

    phone.stage.setProgress(0.95);
    expect(phone.hint.hasAttribute('data-hero-counting')).toBe(false);
  });

  it('拆下来：说明、计数、开关、暂停键都还原，HTML 和挂上去之前一字不差', () => {
    const phone = mountPhone();
    phone.stage.setProgress(legendProgress(2));
    phone.fadeOut();
    phone.stage.frame(16);

    phone.stage.destroy();

    expect(phone.sticky.innerHTML).toBe(phone.stillSticky);
    expect(
      phone.page.querySelectorAll('.sound-toggle, .pause-key'),
    ).toHaveLength(0);
  });
});
