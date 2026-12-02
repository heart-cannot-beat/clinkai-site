// 产品页第 2 屏一圈怎么转（#56）：数和小样 design/motion/products-prototype/ 逐项比，
// 再按时间、按手的动作走一遍，看转到哪、哪个亮着。
import { describe, expect, it } from 'vitest';
import prototype from '../../design/motion/products-prototype/index.html?raw';
import {
  RING_FAN,
  RING_PLACES,
  RING_PRODUCTS,
  RING_TAG,
  ringMiddleProduct,
  ringPlaceOf,
  ringPose,
} from './ads-ring';
import {
  inOutCubic,
  RING_DRAG_STEP,
  RING_DRAG_THRESHOLD,
  RING_TIMING,
  RingTurner,
} from './ads-ring-motion';

/** 小样脚本里 ADS 那一段 */
const ads = prototype.slice(
  prototype.indexOf('// ================= ADS'),
  prototype.indexOf('// ================= CREATORS'),
);
const css = prototype.slice(
  prototype.indexOf('<style>'),
  prototype.indexOf('</style>'),
);
const constant = (name: string) => {
  const match = new RegExp(`\\b${name}=(-?[\\d.]+)`).exec(ads);
  if (!match) throw new Error(`小样里找不到 ${name}`);
  return Number(match[1]);
};
const list = (name: string) => {
  const match = new RegExp(`\\b${name}=\\[([^\\]]+)\\]`).exec(ads);
  if (!match) throw new Error(`小样里找不到 ${name}`);
  return match[1]!.split(',').map(Number);
};

const { first, move, rest } = RING_TIMING;
/** CSS 里的写法：0.7 写成 .7 */
const cssNumber = (value: number) => String(value).replace(/^(-?)0\./, '$1.');
const PERIOD = move + rest;
const HALFMILE = RING_PRODUCTS.findIndex((p) => p.brand === 'Halfmile');
const ACME = RING_PRODUCTS.findIndex((p) => p.brand === 'Acme Charge');

/** 从 0 开始每 16ms 往前走到 time，自己转 */
function runTo(turner: RingTurner, from: number, to: number, auto = true) {
  for (let now = from; now <= to; now += 16) turner.update(now, auto);
  turner.update(to, auto);
}

describe('第 2 屏的数照小样', () => {
  it('七个位置：横坐标、高、亮度、模糊', () => {
    expect(RING_PLACES.map((p) => p.place)).toEqual(list('KP'));
    expect(RING_PLACES.map((p) => p.x)).toEqual(list('KX'));
    expect(RING_PLACES.map((p) => p.height)).toEqual(list('KH'));
    expect(RING_PLACES.map((p) => p.brightness)).toEqual(list('KL'));
    expect(RING_PLACES.map((p) => p.blur)).toEqual(list('KS'));
  });

  it('时长：开头、转、停、动过手以后等多久、每格多少像素', () => {
    expect(first).toBe(constant('FIRST'));
    expect(move).toBe(constant('MOVE'));
    expect(rest).toBe(constant('REST'));
    expect(RING_TIMING.idle).toBe(constant('IDLE'));
    expect(RING_DRAG_STEP).toBe(constant('STEP'));
    expect(ads).toContain(`go(target,${RING_TIMING.settle},outCubic)`);
    expect(ads).toContain(`*${RING_TIMING.fling}/STEP`);
    expect(ads).toContain(
      `ms=${RING_TIMING.bringBase}+${RING_TIMING.bringPerPlace}*Math.abs(d)`,
    );
    expect(ads).toContain(`Math.abs(dx)<${RING_DRAG_THRESHOLD}`);
  });

  it('亮起来：后面的版本摊开多少、标签变多大，过渡多久', () => {
    const { left, right } = RING_FAN;
    expect(css).toContain(
      `.grp.on .bw.l{transform:translate(${left.x}px,${left.y}px) rotate(${left.rotate}deg)}`,
    );
    expect(css).toContain(
      `.grp.on .bw.r{transform:translate(${right.x}px,${right.y}px) rotate(${right.rotate}deg)}`,
    );
    expect(css).toContain(
      `transition:transform ${cssNumber(RING_TIMING.fan / 1000)}s cubic-bezier(.2,.8,.2,1)`,
    );
    expect(css).toContain(
      `scale(${cssNumber(RING_TAG.rest.scale)});transform-origin:100% 0;opacity:${cssNumber(RING_TAG.rest.opacity)}`,
    );
    expect(css).toContain(
      `transition:transform ${cssNumber(RING_TIMING.tagScale / 1000)}s cubic-bezier(.2,1.5,.4,1),opacity ${cssNumber(RING_TIMING.tagOpacity / 1000)}s`,
    );
    expect(css).toContain(
      `.grp.on .pill{transform:translateX(-100%) scale(${RING_TAG.lit.scale});opacity:${RING_TAG.lit.opacity}}`,
    );
  });

  it('位置之间按直线插值；层级是 100 − |位置 − 3| × 10', () => {
    expect(ringPose(2.5).x).toBe((422 + 720) / 2);
    expect(ringPose(2.5).scale).toBeCloseTo((284 + 346) / 2 / 346, 6);
    expect(ringPose(0.5).blur).toBeCloseTo(0.65, 6);
    expect(ringPose(3).z).toBe(100);
    expect(ringPose(0).z).toBe(70);
    expect(ringPose(-0.5).z).toBe(65);
    expect(ringPose(6.2).z).toBe(68);
  });

  it('整圈往左挪：位置 0 的那个先走到 -0.5（左边屏幕外），再从 6.5（右边屏幕外）进来落到 6', () => {
    expect(ringPlaceOf(0, 0)).toBe(0);
    expect(ringPlaceOf(0, 0.4)).toBeCloseTo(-0.4, 6);
    expect(ringPlaceOf(0, 0.6)).toBeCloseTo(6.4, 6);
    expect(ringPlaceOf(0, 1)).toBe(6);
    expect(ringPlaceOf(3, 1)).toBe(2);
    expect(ringMiddleProduct(0)).toBe(HALFMILE);
    expect(ringMiddleProduct(1)).toBe(ACME);
  });
});

describe('第 2 屏自己转', () => {
  it('开头 1500ms 是静态帧：Halfmile 在中间，亮着', () => {
    const turner = new RingTurner();
    runTo(turner, 0, first - 1);

    expect(turner.turned).toBe(0);
    expect(turner.lit).toBe(HALFMILE);
    expect(turner.light(HALFMILE, first - 1)).toEqual({
      fan: 1,
      tagScale: 1,
      tagOpacity: 1,
    });
    expect(turner.light(0, first - 1)).toEqual({
      fan: 0,
      tagScale: 0,
      tagOpacity: 0,
    });
  });

  it('之后每 3200ms 转一格：1100ms 转（三次方缓入缓出），2100ms 停；转的时候没有哪个是亮的', () => {
    const turner = new RingTurner();
    runTo(turner, 0, first + move / 4);
    expect(turner.turned).toBeCloseTo(inOutCubic(0.25), 2);
    expect(turner.lit).toBeNull();

    runTo(turner, first + move / 4, first + move);
    expect(turner.turned).toBe(1);
    expect(turner.lit).toBe(ACME);

    runTo(turner, first + move, first + PERIOD - 1);
    expect(turner.turned).toBe(1);
    runTo(turner, first + PERIOD - 1, first + PERIOD + move);
    expect(turner.turned).toBe(2);
  });

  it('转满七格回到 Halfmile 在中间；轮到中间的顺序就是静态帧从左到右的顺序', () => {
    const turner = new RingTurner();
    const order: (number | null)[] = [];
    let now = 0;
    for (let step = 1; step <= 7; step += 1) {
      const settled = first + (step - 1) * PERIOD + move;
      runTo(turner, now, settled);
      now = settled;
      order.push(turner.lit);
    }

    expect(turner.turned).toBe(7);
    expect(order.map((i) => RING_PRODUCTS[i!]!.brand)).toEqual([
      'Acme Charge',
      'Fernwell',
      'Nibbl',
      'Nookbot',
      'Dawnroast',
      'Fieldcell',
      'Halfmile',
    ]);
  });

  it('停在中间的那个亮起来：后面的版本 700ms 摊开，标签 500ms 变大（冲过头一点）；离开中间时收回去', () => {
    const turner = new RingTurner();
    const litAt = first + move;
    runTo(turner, 0, litAt);
    const peak = Math.max(
      ...Array.from(
        { length: 50 },
        (_, i) => turner.light(ACME, litAt + i * 10).tagScale,
      ),
    );

    expect(turner.light(ACME, litAt).fan).toBe(0);
    expect(turner.light(ACME, litAt + 350).fan).toBeGreaterThan(0.8);
    expect(turner.light(ACME, litAt + 700).fan).toBe(1);
    expect(peak).toBeGreaterThan(1);
    expect(turner.light(ACME, litAt + 500).tagScale).toBe(1);
    expect(turner.light(ACME, litAt + 400).tagOpacity).toBe(1);
    // Halfmile 一开始转就收回去
    expect(turner.light(HALFMILE, first + 700).fan).toBe(0);
    expect(turner.light(HALFMILE, first + 350).fan).toBeGreaterThan(0);
  });

  it('不让自己转（按了暂停）：不再转', () => {
    const turner = new RingTurner();
    runTo(turner, 0, first * 4, false);
    expect(turner.turned).toBe(0);
  });
});

describe('第 2 屏用手转', () => {
  it('拖：一圈跟着手转，可以停在两格之间；松手落到最近的一格（360ms，先快后慢）', () => {
    const turner = new RingTurner();
    turner.startDrag(100);
    expect(turner.lit).toBeNull();
    // 往左拖了 1.3 格：一圈跟着往左，转的格数变多
    turner.dragBy(-1.3);
    expect(turner.turned).toBeCloseTo(1.3, 6);
    // 拖的时候不自己转
    runTo(turner, 100, first + 10);
    expect(turner.turned).toBeCloseTo(1.3, 6);

    turner.endDrag(0, 2000);
    turner.update(2000 + 180, true);
    expect(turner.turned).toBeGreaterThan(1);
    expect(turner.turned).toBeLessThan(1.3);
    turner.update(2000 + 360, true);
    expect(turner.turned).toBe(1);
    expect(turner.lit).toBe(ACME);
  });

  it('松手时手还在动：顺着手的方向多算一点，最多多转一格', () => {
    const fling = (dragged: number, flingPlaces: number) => {
      const turner = new RingTurner();
      turner.startDrag(0);
      turner.dragBy(dragged);
      turner.endDrag(flingPlaces, 0);
      return turner.target;
    };
    // 往左拖了 0.3 格，手还在快速往左：落到下一格
    expect(fling(-0.3, -0.8)).toBe(1);
    // 往左拖了大约一格：松手落在下一个产品上
    expect(fling(-1.02, 0)).toBe(1);
    // 再快也最多多转一格
    expect(fling(-0.3, -5)).toBe(1);
    expect(fling(0.4, 5)).toBe(-1);
  });

  it('动过手以后等 5000ms 才接着自己转', () => {
    const turner = new RingTurner();
    turner.startDrag(0);
    turner.dragBy(-1);
    turner.endDrag(0, 1000);
    const resume = 1000 + RING_TIMING.settle + RING_TIMING.idle;

    expect(turner.nextAutoAt).toBe(resume);
    runTo(turner, 1000, resume - 1);
    expect(turner.turned).toBe(1);
    runTo(turner, resume - 1, resume + move);
    expect(turner.turned).toBe(2);
  });

  it('点旁边的产品：它转到中间，走近的那一边，用时 420ms 加每格 160ms', () => {
    const turner = new RingTurner();
    expect(turner.bringToMiddle(6, 0)).toBe(true);
    expect(turner.target).toBe(3);
    runTo(turner, 0, 420 + 160 * 3);
    expect(turner.lit).toBe(6);
    expect(turner.nextAutoAt).toBe(420 + 160 * 3 + RING_TIMING.idle);

    // Halfmile 在最右边（位置 6）：往右转三格比往左转四格近
    const other = new RingTurner();
    other.bringToMiddle(0, 0);
    expect(other.target).toBe(-3);
  });

  it('已经在中间的不动；正在转的时候点不算（照小样）', () => {
    const turner = new RingTurner();
    expect(turner.bringToMiddle(HALFMILE, 0)).toBe(false);
    expect(turner.turning).toBe(false);

    runTo(turner, 0, first + 100);
    expect(turner.bringToMiddle(0, first + 100)).toBe(false);
  });

  it('键盘上的上一个、下一个产品：各转一格；正在转时接着那一段的终点再转', () => {
    const turner = new RingTurner();
    turner.step(1, 0);
    expect(turner.target).toBe(1);
    turner.step(1, 100);
    expect(turner.target).toBe(2);
    runTo(turner, 100, 100 + 420 + 160);
    expect(turner.turned).toBe(2);
    turner.step(-1, 700);
    expect(turner.target).toBe(1);
  });

  it('不让自己转（按了暂停）时，用手转照常', () => {
    const turner = new RingTurner();
    turner.step(1, 0);
    runTo(turner, 0, 600, false);
    expect(turner.turned).toBe(1);
    expect(turner.lit).toBe(ACME);
    runTo(turner, 600, 20000, false);
    expect(turner.turned).toBe(1);
  });

  it('busy / settledAt：手的动作和之后的亮起来什么时候走完', () => {
    const turner = new RingTurner();
    expect(turner.busy(0)).toBe(false);
    turner.step(1, 0);
    expect(turner.busy(10)).toBe(true);
    expect(turner.settledAt(10)).toBe(580 + RING_TIMING.fan);
    runTo(turner, 0, 580 + RING_TIMING.fan);
    expect(turner.busy(580 + RING_TIMING.fan)).toBe(false);
  });
});
