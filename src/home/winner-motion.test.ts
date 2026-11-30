import { describe, expect, it } from 'vitest';
import winnerDesign from '../../design/screens/03-winner.html?raw';
import nextRoundDesign from '../../design/screens/03b-next-round.html?raw';
import tilesJson from '../../design/wall/tiles.json';
import { NEXT_ROUND_TILES } from './next-round';
import {
  BIG_CARD,
  BRAND,
  brandShift,
  cardStyles,
  cardTransform,
  CARD_FONT,
  counterFrame,
  growStart,
  growthOrder,
  mixLayout,
  PRODUCT_HEIGHT,
  PRODUCT_WIDTH,
  SMALL_CARD,
  TILE_CONTENT,
  tileLayout,
  WINNER_TIMING,
  winnerFrame,
  type CardLayout,
  type Reveal,
  type WinnerPlan,
} from './winner-motion';

// 第 3 屏的动法（M-04）：没有小样，三个关键帧是第 2 屏落定的墙、03-winner.html、03b-next-round.html。
// 这里看两件事：一、卡片的三种排法和交接包里的数一致（设计稿的内联样式、tiles.json 里那张横幅）；
// 二、按进度算出来的样子在关键帧上是静态帧，中间连续、往回算原样倒回去，计数 40 → 1 → 8。
// 页面上改得对不对在 03-winner.scene.test.ts，像素和设计稿比在截图对比（npm run test:visual）。

/** 设计稿里一段内联样式：属性名 → 值 */
function styleOf(tag: string): Map<string, string> {
  const style = /\sstyle="([^"]*)"/.exec(tag)?.[1] ?? '';
  return new Map(
    style
      .split(';')
      .map((rule) => rule.split(':').map((part) => part.trim()))
      .filter((pair): pair is [string, string] => pair.length === 2)
      .map(([name, value]) => [name, value]),
  );
}

const pxOf = (style: Map<string, string>, name: string) => {
  const value = style.get(name);
  if (!value?.endsWith('px')) throw new Error(`设计稿里没有 ${name}：${value}`);
  return Number.parseFloat(value);
};

const rotateOf = (style: Map<string, string>) =>
  Number(
    /rotate\((-?[\d.]+)deg\)/.exec(style.get('transform') ?? '')?.[1] ?? 0,
  );

/** 设计稿里第一个能匹配上的开始标签 */
function tagIn(html: string, pattern: RegExp): string {
  const found = pattern.exec(html)?.[0];
  if (!found) throw new Error(`设计稿里找不到 ${pattern}`);
  return found;
}

/** 设计稿里一张卡片（figure）的排法，换算成 CardLayout */
function designLayout(html: string): CardLayout & { fontSize: number } {
  const figure = tagIn(html, /<figure\b[^>]*>/);
  const body = html.slice(html.indexOf(figure));
  const [mute, city] = [...body.matchAll(/<p lang="en"[^>]*>/g)].map((match) =>
    styleOf(match[0]),
  );
  const product = styleOf(tagIn(body, /<img\b[^>]*>/));
  const box = styleOf(figure);
  const fontSize = pxOf(mute!, 'font-size');
  const width = pxOf(product, 'width');
  const height = pxOf(product, 'height');
  return {
    box: {
      left: pxOf(box, 'left'),
      top: pxOf(box, 'top'),
      width: pxOf(box, 'width'),
      height: pxOf(box, 'height'),
    },
    rotate: rotateOf(box),
    mute: {
      left: pxOf(mute!, 'left'),
      top: pxOf(mute!, 'top'),
      scale: fontSize / CARD_FONT,
      letterSpacing: Number.parseFloat(mute!.get('letter-spacing')!),
    },
    city: {
      left: pxOf(city!, 'left'),
      top: pxOf(city!, 'top'),
      scale: pxOf(city!, 'font-size') / CARD_FONT,
      letterSpacing: Number.parseFloat(city!.get('letter-spacing')!),
    },
    cityOpacity: Number(city!.get('opacity')),
    product: {
      x: pxOf(product, 'left') + width / 2,
      y: pxOf(product, 'top') + height / 2,
      scale: width / PRODUCT_WIDTH,
      rotate: rotateOf(product),
    },
    fontSize,
  };
}

const winnerTile = tilesJson.tiles.find((tile) => tile.winner)!;

const PLAN: WinnerPlan = {
  tile: {
    left: winnerTile.left,
    top: winnerTile.top,
    width: winnerTile.width,
    height: winnerTile.height,
  },
  counter: {
    wall: {
      label: '03 / 广告投放 · 出素材',
      value: 40,
      lines: ['个版本，同一个创意', '7 种语言 · 4 种尺寸 · 示例'],
    },
    test: {
      label: '03 / 广告投放 · 测试',
      value: 1,
      lines: ['个胜出，40 个版本里测出来的', '把预算加到这一张上 · 示例'],
    },
    next: {
      label: '03 / 广告投放 · 下一轮',
      value: 8,
      lines: ['个新版本，从赢的那一张长出来', '每一轮的结果，都喂给下一轮'],
    },
  },
  order: growthOrder(NEXT_ROUND_TILES),
};

const MEASURE = { cover: 1, brandShift: 0 };
const frameAt = (p: number, measure = MEASURE) => winnerFrame(PLAN, p, measure);
const STEPS = Array.from({ length: 1001 }, (_, i) => i / 1000);
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

function expectLayout(actual: CardLayout, expected: CardLayout) {
  for (const key of ['left', 'top', 'width', 'height'] as const) {
    close(actual.box[key], expected.box[key]);
  }
  close(actual.rotate, expected.rotate);
  for (const line of ['mute', 'city'] as const) {
    for (const key of ['left', 'top', 'scale', 'letterSpacing'] as const) {
      close(actual[line][key], expected[line][key]);
    }
  }
  close(actual.cityOpacity, expected.cityOpacity);
  for (const key of ['x', 'y', 'scale', 'rotate'] as const) {
    close(actual.product[key], expected.product[key]);
  }
}

describe('卡片的三种排法和交接包一致', () => {
  it('第 1 拍结束的大卡片：照 design/screens/03-winner.html', () => {
    const design = designLayout(winnerDesign);

    expect(design.fontSize).toBe(CARD_FONT);
    expect(
      pxOf(
        styleOf(tagIn(winnerDesign, /<img src="[^"]*cut_hero[^>]*>/)),
        'height',
      ),
    ).toBe(PRODUCT_HEIGHT);
    expectLayout(BIG_CARD, design);
  });

  it('第 2 拍左边那一张：照 design/screens/03b-next-round.html', () => {
    expectLayout(SMALL_CARD, designLayout(nextRoundDesign));
  });

  it('墙里那张横幅：照 design/wall/tiles.json 里 winner 为 true 的那一张（墙右下的钴蓝横幅）', () => {
    const text = styleOf(
      tagIn(winnerTile.html, /<span style="[^"]*font-size[^>]*>/),
    );
    const product = styleOf(tagIn(winnerTile.html, /<img\b[^>]*>/));

    expect(winnerTile).toMatchObject({
      left: 1162,
      top: 545,
      width: 316,
      height: 165,
      background: '#2743C9',
    });
    expect(winnerTile.html).toContain('pebble_cut_hero.webp');
    expect(winnerTile.html).toContain('Mute<br>the city.');
    expect(TILE_CONTENT.text).toEqual({
      left: pxOf(text, 'left'),
      top: pxOf(text, 'top'),
      fontSize: pxOf(text, 'font-size'),
      lineHeight: Number(text.get('line-height')),
      letterSpacing: Number.parseFloat(text.get('letter-spacing')!),
    });
    expect(TILE_CONTENT.product).toEqual({
      left: pxOf(product, 'left'),
      top: pxOf(product, 'top'),
      width: pxOf(product, 'width'),
      height: pxOf(product, 'height'),
      rotate: rotateOf(product),
    });
  });

  it('品牌那一行：两张设计稿里的位置和字号', () => {
    const brand = (html: string) =>
      styleOf(
        tagIn(
          html.slice(html.indexOf('<figure')),
          /<p style="[^"]*bottom[^>]*>/,
        ),
      );

    for (const [html, expected] of [
      [winnerDesign, BRAND.big],
      [nextRoundDesign, BRAND.small],
    ] as const) {
      const style = brand(html);
      expect({
        left: pxOf(style, 'left'),
        bottom: pxOf(style, 'bottom'),
        fontSize: pxOf(style, 'font-size'),
      }).toEqual(expected);
    }
  });

  it('横幅换算到大卡片的字上：缩到 30px，摆在横幅里两行字的位置（行高差的一半往下挪）', () => {
    const layout = tileLayout(PLAN.tile);

    expect(layout.box).toEqual(PLAN.tile);
    close(layout.mute.scale, 30 / 250);
    close(layout.mute.left, 13);
    close(layout.mute.top, 13 + ((1.06 - 0.9) * 30) / 2);
    close(layout.city.top, 13 + 1.06 * 30 + ((1.06 - 0.9) * 30) / 2);
    close(layout.city.letterSpacing, -0.015);
    expect(layout.cityOpacity).toBe(1);
    close(layout.product.x, 139 + 158 / 2);
    close(layout.product.scale, 158 / 700);
    expect(layout.product.rotate).toBe(-8);
  });
});

describe('关键帧', () => {
  const hiddenBeatTwo = (p: number) => {
    const frame = frameAt(p);
    return [
      frame.nextCard,
      frame.roundOne,
      frame.arrow,
      frame.roundTwo,
      ...frame.tiles,
    ];
  };

  it('进度 0：第 2 屏落定时的样子，彩色的墙、胜出的那一张在原位，计数 40 个版本', () => {
    const frame = frameAt(0);

    expect(frame.wall).toEqual({
      state: 'moving',
      grayscale: 0,
      brightness: 1,
      opacity: 1,
    });
    expect(frame.winnerInWall).toBe(true);
    expect(frame.card).toEqual({ state: 'hidden' });
    for (const pose of hiddenBeatTwo(0))
      expect(pose).toEqual({ state: 'hidden' });
    expect(frame.counter).toEqual({
      ...PLAN.counter.wall,
      labelOpacity: 1,
      linesOpacity: 1,
    });
  });

  it.each([0.45, 0.47, 0.4999])(
    '进度 %s（第 1 拍结束，停一下）：灰墙、大卡片都是静态帧，胜出的那一张不在墙里，计数 1 个胜出',
    (p) => {
      const frame = frameAt(p);

      expect(frame.wall).toEqual({ state: 'still' });
      expect(frame.winnerInWall).toBe(false);
      expect(frame.card).toEqual({ state: 'still' });
      for (const pose of hiddenBeatTwo(p))
        expect(pose).toEqual({ state: 'hidden' });
      expect(frame.counter).toEqual({
        ...PLAN.counter.test,
        labelOpacity: 1,
        linesOpacity: 1,
      });
    },
  );

  it.each([0.95, 0.97, 1])(
    '进度 %s（第 2 拍结束，停住）：墙和大卡片都走了，第 2 拍每样东西都是静态帧，计数 8 个新版本',
    (p) => {
      const frame = frameAt(p);

      expect(frame.wall).toEqual({ state: 'hidden' });
      expect(frame.card).toEqual({ state: 'hidden' });
      for (const pose of hiddenBeatTwo(p))
        expect(pose).toEqual({ state: 'still' });
      expect(frame.counter).toEqual({
        ...PLAN.counter.next,
        labelOpacity: 1,
        linesOpacity: 1,
      });
    },
  );

  it('进度超出 0 到 1 时按两头算', () => {
    expect(frameAt(-0.2)).toEqual(frameAt(0));
    expect(frameAt(1.3)).toEqual(frameAt(1));
  });
});

describe('第 1 拍：去色变暗，抽出来', () => {
  it('0 → 0.15 墙越来越灰、越来越暗，到 0.15 正好是静态帧的 grayscale(1) brightness(0.38)', () => {
    let gray = -1;
    for (const p of STEPS.filter((p) => p < WINNER_TIMING.grayEnd)) {
      const { wall } = frameAt(p);
      if (wall.state !== 'moving') throw new Error(`进度 ${p} 墙应该在变`);
      expect(wall.grayscale).toBeGreaterThanOrEqual(gray);
      gray = wall.grayscale;
    }
    const end = frameAt(WINNER_TIMING.grayEnd - 1e-9).wall;
    expect(end.state === 'moving' && end.grayscale).toBeCloseTo(1, 5);
    expect(end.state === 'moving' && end.brightness).toBeCloseTo(0.38, 5);
    expect(frameAt(WINNER_TIMING.grayEnd).wall).toEqual({ state: 'still' });
  });

  it('胜出的那一张离开原位的那一刻，卡片正好盖在它在墙里的位置上（墙放大了也一样）', () => {
    for (const cover of [1, 1.111, 1.25]) {
      const card = frameAt(WINNER_TIMING.pullStart, {
        cover,
        brandShift: 0,
      }).card;
      if (card.state !== 'moving') throw new Error('抽出来的时候卡片应该在动');

      expectLayout(card.layout, tileLayout(PLAN.tile));
      expect(card.cover).toBe(cover);
      // 卡片中心以画布中心为原点放大 cover 倍，落在墙里那张放大以后的中心
      const [, dx, dy] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(
        cardTransform(card),
      )!;
      // 写进样式的数留三位小数
      expect(1162 + 158 + Number(dx)).toBeCloseTo(
        720 + cover * (1162 + 158 - 720),
        2,
      );
      expect(545 + 82.5 + Number(dy)).toBeCloseTo(
        450 + cover * (545 + 82.5 - 450),
        2,
      );
      expect(card.shadow).toBe(0);
      expect(card.badgeOpacity).toBe(0);
      expect(card.brand.opacity).toBe(0);
    }
    expect(frameAt(WINNER_TIMING.pullStart - 1e-9).winnerInWall).toBe(true);
    expect(frameAt(WINNER_TIMING.pullStart).winnerInWall).toBe(false);
  });

  it('抽出来的一路：越来越大、慢慢歪到 2 度，最后正好是大卡片，「胜出」在最后一段出现', () => {
    let width = 0;
    let rotate = -1;
    for (const p of STEPS.filter(
      (p) => p >= WINNER_TIMING.pullStart && p < WINNER_TIMING.pullEnd,
    )) {
      const card = frameAt(p).card;
      if (card.state !== 'moving') throw new Error(`进度 ${p} 卡片应该在动`);
      expect(card.layout.box.width).toBeGreaterThanOrEqual(width);
      expect(card.layout.rotate).toBeGreaterThanOrEqual(rotate);
      width = card.layout.box.width;
      rotate = card.layout.rotate;
      if (p < WINNER_TIMING.badgeIn[0]) expect(card.badgeOpacity).toBe(0);
    }
    const end = frameAt(WINNER_TIMING.pullEnd - 1e-9, {
      cover: 1.2,
      brandShift: 0,
    }).card;
    if (end.state !== 'moving')
      throw new Error('抽出来的最后一刻卡片应该还在动');
    expectLayout(end.layout, BIG_CARD);
    expect(end.cover).toBeCloseTo(1, 6);
    expect(end.shadow).toBeCloseTo(1, 6);
    expect(end.badgeOpacity).toBe(1);
    expect(end.brand.opacity).toBe(1);
  });

  it('到大卡片时写出来的样式就是静态帧的样子：只歪 2 度，投影是 0 50px 90px', () => {
    const end = frameAt(WINNER_TIMING.pullEnd - 1e-12).card;
    if (end.state !== 'moving') throw new Error('卡片应该还在动');
    const styles = cardStyles(end);

    expect(styles.card).toMatchObject({
      left: '150px',
      top: '76px',
      width: '1210px',
      height: '654px',
      transform: 'translate(0px, 0px) rotate(2deg) scale(1)',
      'box-shadow': '0 50px 90px rgba(0, 0, 0, 0.55)',
    });
    expect(styles.mute.transform).toBe('translate(0px, 0px) scale(1)');
    expect(styles.city).toMatchObject({
      opacity: '0.2',
      'letter-spacing': '-0.045em',
    });
    expect(styles.product.transform).toBe(
      'translate(0px, 0px) rotate(-9deg) scale(1)',
    );
  });

  it('计数：0.15 起旧的说明淡出，数字从 40 一路滚到 1（只减不增），落到 1 以后新的说明才出来', () => {
    let value = 40;
    const seen = new Set<number>();
    for (const p of STEPS.filter((p) => p >= 0.15 && p < 0.5)) {
      const counter = frameAt(p).counter;
      expect(counter.value).toBeLessThanOrEqual(value);
      value = counter.value;
      seen.add(value);
      if (counter.value !== 1 && p >= WINNER_TIMING.countdown[0]) {
        expect(counter.linesOpacity, `进度 ${p}`).toBe(0);
      }
    }
    expect(seen.has(40)).toBe(true);
    expect(seen.has(1)).toBe(true);
    // 「滚」：中间的数一个个出来，不是一下跳到 1
    expect(seen.size).toBeGreaterThan(20);
  });
});

describe('第 2 拍：灰墙淡出，转正缩到左边，长出 8 张', () => {
  it('0.5 → 0.62 灰墙淡出，之后底色是纯深色', () => {
    let opacity = 2;
    for (const p of STEPS.filter(
      (p) => p >= 0.5 && p < WINNER_TIMING.wallFade[1],
    )) {
      const { wall } = frameAt(p);
      if (wall.state !== 'moving') throw new Error(`进度 ${p} 墙应该在淡出`);
      expect(wall.opacity).toBeLessThanOrEqual(opacity);
      opacity = wall.opacity;
    }
    expect(frameAt(WINNER_TIMING.wallFade[1]).wall).toEqual({
      state: 'hidden',
    });
  });

  it('大卡片转正、缩到左边：0.63 正好是第 2 拍那一张的排法，0.63 → 0.65 换成第 2 拍静态帧里的那一张', () => {
    const shrunk = frameAt(WINNER_TIMING.shrink[1]).card;
    if (shrunk.state !== 'moving') throw new Error('换之前卡片应该还在');

    expectLayout(shrunk.layout, SMALL_CARD);
    expect(shrunk.badgeOpacity).toBe(0);
    expect(shrunk.tagOpacity).toBe(0);
    expect(shrunk.shadow).toBe(0);
    expect(frameAt(0.62).nextCard).toEqual({ state: 'hidden' });
    expect(frameAt(0.64).nextCard).toMatchObject({ state: 'moving' });
    expect(frameAt(WINNER_TIMING.swap[1]).nextCard).toEqual({ state: 'still' });
    expect(frameAt(WINNER_TIMING.swap[1]).card).toEqual({ state: 'hidden' });
  });

  it('品牌那一行跟着缩：挪到第 2 拍的位置，字号 14 → 12，量出来的差也补上', () => {
    const card = frameAt(WINNER_TIMING.shrink[1], {
      cover: 1,
      brandShift: 3,
    }).card;
    if (card.state !== 'moving') throw new Error('卡片应该还在');

    expect(card.brand.x).toBe(28 - 48);
    expect(card.brand.y).toBe(34 - 22 + 3);
    close(card.brand.scale, 12 / 14);
  });

  it('新版本「从左上到右下依次」长出来：按到左上角的远近排，一张接一张，最后一张 0.95 长好', () => {
    expect(PLAN.order).toEqual([0, 1, 4, 2, 5, 3, 6, 7]);
    const starts = PLAN.order.map((_, k) => growStart(k, PLAN.order.length));
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts[0]).toBeGreaterThanOrEqual(WINNER_TIMING.arrow[0]);
    close(starts.at(-1)! + WINNER_TIMING.growEach, WINNER_TIMING.growEnd);

    const before = frameAt(starts[1]!);
    expect(before.tiles[PLAN.order[0]!]!.state).toBe('moving');
    expect(before.tiles[PLAN.order[2]!]).toEqual({ state: 'hidden' });
  });

  it('长出来的途中：从左上角开始放大、淡进来，透明度和大小都在 0 到 1 之间', () => {
    for (const p of STEPS.filter((p) => p >= 0.65 && p < 0.95)) {
      for (const pose of frameAt(p).tiles) {
        if (pose.state !== 'moving') continue;
        expect(pose.opacity).toBeGreaterThanOrEqual(0);
        expect(pose.opacity).toBeLessThanOrEqual(1);
        expect(pose.scale).toBeGreaterThan(0);
        expect(pose.scale).toBeLessThanOrEqual(1);
      }
    }
  });

  it('箭头和两行「第几轮」在卡片落定前后出现', () => {
    expect(frameAt(0.57).roundOne).toEqual({ state: 'hidden' });
    expect(frameAt(0.65).roundOne).toEqual({ state: 'still' });
    expect(frameAt(0.649).arrow).toEqual({ state: 'hidden' });
    expect(frameAt(0.68)).toMatchObject({ arrow: { state: 'moving' } });
    expect(frameAt(0.73).roundTwo).toEqual({ state: 'still' });
  });

  it('计数：从 1 滚到 8，每露面一张加 1（只增不减），说明换成「每一轮的结果，都喂给下一轮」', () => {
    let value = 1;
    const seen: number[] = [];
    for (const p of STEPS.filter((p) => p >= 0.5)) {
      const counter = frameAt(p).counter;
      expect(counter.value).toBeGreaterThanOrEqual(value);
      if (counter.value !== value) seen.push(counter.value);
      value = counter.value;
      if (p >= WINNER_TIMING.nextCounterIn[0]) {
        expect(counter.lines[1]).toBe('每一轮的结果，都喂给下一轮');
      }
    }
    expect(seen).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });

  it('不出现任何效果数字：计数块里只有张数，说明照抄静态帧', () => {
    const lines = new Set(STEPS.flatMap((p) => frameAt(p).counter.lines));
    const labels = new Set(STEPS.map((p) => frameAt(p).counter.label));

    expect([...lines].sort()).toEqual(
      [
        ...PLAN.counter.wall.lines,
        ...PLAN.counter.test.lines,
        ...PLAN.counter.next.lines,
      ].sort(),
    );
    expect(labels.size).toBe(3);
    expect([...lines].join('')).not.toMatch(/%|倍|提升|ROI|CTR/i);
  });
});

describe('往回滚原样倒回去', () => {
  it('每一帧只由进度决定：先滚到底再回来，和第一次算出来的一样', () => {
    const forward = STEPS.map((p) => frameAt(p));
    const backward = [...STEPS]
      .reverse()
      .map((p) => frameAt(p))
      .reverse();

    expect(backward).toEqual(forward);
  });

  it('透明度都在 0 到 1 之间', () => {
    const opacities = (pose: Reveal) =>
      pose.state === 'moving' ? [pose.opacity] : [];
    for (const p of STEPS) {
      const frame = frameAt(p);
      for (const value of [
        ...[
          frame.nextCard,
          frame.roundOne,
          frame.arrow,
          frame.roundTwo,
          ...frame.tiles,
        ].flatMap(opacities),
        frame.counter.labelOpacity,
        frame.counter.linesOpacity,
      ]) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('两个小算法', () => {
  it('mixLayout：两头就是两种排法', () => {
    expectLayout(mixLayout(BIG_CARD, SMALL_CARD, 0), BIG_CARD);
    expectLayout(mixLayout(BIG_CARD, SMALL_CARD, 1), SMALL_CARD);
  });

  it('brandShift：大卡片那一行比字高，字在中间；量不到时不挪', () => {
    // 第 2 拍那一行高 14.5（12px 的字），大卡片那一行高 24.5（被示例标签撑高）
    close(brandShift(24.5, 14.5), ((24.5 - (14.5 * 14) / 12) / 2) * (12 / 14));
    expect(brandShift(0, 14.5)).toBe(0);
    expect(brandShift(24.5, 0)).toBe(0);
  });

  it('counterFrame 第 2 拍不会超过 8，也不会低于 1', () => {
    expect(counterFrame(PLAN, 0.7, 0).value).toBe(1);
    expect(counterFrame(PLAN, 1, 20).value).toBe(8);
  });
});
