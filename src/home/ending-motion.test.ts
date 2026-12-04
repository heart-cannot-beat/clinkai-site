import { describe, expect, it } from 'vitest';
import {
  ENDING_DESKTOP,
  ENDING_TIMING,
  endingPhone,
  FOOTER_RISE,
  footerShown,
  lineShown,
  lineStyle,
  PERIOD_BOUNCE,
  PERIOD_FALL,
  periodDrop,
  periodOffset,
  periodWaiting,
  shadowScale,
  shadowStrength,
  SHADOW_REACH,
} from './ending-motion';

// 第 6 屏的公式（M-06）：design/motion.md「06 结尾：一个点」的表格——
// 0 → 0.4 MAKE IT 和 COUNT 两行进场；0.4 → 0.6 句号从上方落下，弹一次落定；
// 0.6 → 1 下面的介绍、两个产品名和两个按钮出现。结束画面是静态帧。

/** 0 到 1 之间每隔 0.001 取一个进度 */
const STEPS = Array.from({ length: 1001 }, (_, step) => step / 1000);
const FOOTER = [
  ENDING_TIMING.intro,
  ENDING_TIMING.products,
  ENDING_TIMING.actions,
];

describe('表格里的三段', () => {
  it('两行大字在 0 → 0.4 里进场，MAKE IT 先走', () => {
    const [make, count] = ENDING_TIMING.lines;

    expect(make!.start).toBe(0);
    expect(count!.end).toBe(0.4);
    expect(make!.start).toBeLessThan(count!.start);
    expect(make!.end).toBeLessThanOrEqual(count!.end);
  });

  it('句号在 0.4 → 0.6 里落下、弹一次、落定', () => {
    const { start, land, bounce, settle } = ENDING_TIMING.period;

    expect(start).toBe(0.4);
    expect(settle).toBe(0.6);
    expect(start < land && land < bounce && bounce < settle).toBe(true);
  });

  it('下面三样从 0.6 起依次出现：介绍、产品名、按钮，到 1 之前都出全了', () => {
    expect(ENDING_TIMING.intro.start).toBe(0.6);
    for (let index = 1; index < FOOTER.length; index += 1) {
      expect(FOOTER[index]!.start).toBeGreaterThan(FOOTER[index - 1]!.start);
    }
    for (const span of FOOTER) expect(span.end).toBeLessThan(1);
  });
});

describe('两行大字', () => {
  it('进度 0 时整行藏着，各自的段结束时露全', () => {
    ENDING_TIMING.lines.forEach((span, index) => {
      expect(lineShown(0, index)).toBe(0);
      expect(lineShown(span.start, index)).toBe(0);
      expect(lineShown(span.end, index)).toBe(1);
      expect(lineShown(1, index)).toBe(1);
    });
  });

  it('只往上走：露出来的越来越多', () => {
    for (const index of [0, 1]) {
      const series = STEPS.map((progress) => lineShown(progress, index));
      for (let step = 1; step < series.length; step += 1) {
        expect(series[step]!).toBeGreaterThanOrEqual(series[step - 1]!);
      }
    }
  });

  it('藏着的样子：整行往下错开一行高，底下裁掉一行高', () => {
    expect(lineStyle(0)).toEqual({
      transform: 'translate3d(0, 100.000%, 0)',
      clipPath: 'inset(0 0 100.000% 0)',
    });
    expect(lineStyle(0.25)).toEqual({
      transform: 'translate3d(0, 75.000%, 0)',
      clipPath: 'inset(0 0 75.000% 0)',
    });
  });

  it('露全了就回到静态帧：不留裁切（不然落下来的句号会被 COUNT 这一行挡住）', () => {
    expect(lineStyle(1)).toBeNull();
  });

  it('句号开始落的时候，两行都已经露全', () => {
    const { start } = ENDING_TIMING.period;

    expect(lineStyle(lineShown(start, 0))).toBeNull();
    expect(lineStyle(lineShown(start, 1))).toBeNull();
  });

  it('没有的行：报错', () => {
    expect(() => lineShown(0, 2)).toThrow('第 2 行');
  });
});

describe('句号', () => {
  const { start, land, bounce, settle } = ENDING_TIMING.period;

  it('0.4 之前在画布上面等着，藏起来', () => {
    expect(periodOffset(0)).toBe(-PERIOD_FALL);
    expect(periodOffset(start)).toBe(-PERIOD_FALL);
    expect(periodWaiting(0)).toBe(true);
    expect(periodWaiting(start)).toBe(true);
    expect(periodWaiting(start + 0.001)).toBe(false);
  });

  it('从画布外面落下来：句号（顶 477、直径 186）往上 PERIOD_FALL 时整个在画布上面', () => {
    expect(477 + 186 - PERIOD_FALL).toBeLessThan(0);
  });

  it('越落越快，land 那一刻落地', () => {
    const falling = STEPS.filter(
      (progress) => progress > start && progress < land,
    );
    const speeds = falling
      .slice(1)
      .map(
        (progress, index) =>
          periodOffset(progress) - periodOffset(falling[index]!),
      );
    for (let index = 1; index < speeds.length; index += 1) {
      expect(speeds[index]!).toBeGreaterThan(speeds[index - 1]!);
    }
    expect(periodOffset(land)).toBe(0);
  });

  it('只弹一次：bounce 那一刻弹到最高 PERIOD_BOUNCE，settle 落定', () => {
    expect(periodOffset(bounce)).toBe(-PERIOD_BOUNCE);
    expect(periodOffset(settle)).toBe(0);

    const after = STEPS.filter((progress) => progress >= land);
    const landings = after.filter(
      (progress, index) =>
        index > 0 &&
        periodOffset(progress) === 0 &&
        periodOffset(after[index - 1]!) !== 0,
    );
    expect(landings).toHaveLength(1);
    for (const progress of after) {
      expect(periodOffset(progress)).toBeGreaterThanOrEqual(-PERIOD_BOUNCE);
      expect(periodOffset(progress)).toBeLessThanOrEqual(0);
    }
  });

  it('落定以后到 1 都停在静态帧的位置', () => {
    for (const progress of STEPS.filter((value) => value >= settle)) {
      expect(Object.is(periodOffset(progress), 0)).toBe(true);
    }
  });

  it('只是进度的函数：往回滚原样倒回去', () => {
    const forward = STEPS.map(periodOffset);
    const backward = [...STEPS].reverse().map(periodOffset).reverse();

    expect(backward).toEqual(forward);
  });
});

describe('地上的影子', () => {
  it('句号落在地上时就是静态帧：全实、原大', () => {
    expect(shadowStrength(0)).toBe(1);
    expect(shadowScale(1)).toBe(1);
  });

  it('句号离地 SHADOW_REACH 以上时看不见，越近越实、越大', () => {
    expect(shadowStrength(-PERIOD_FALL)).toBe(0);
    expect(shadowStrength(-SHADOW_REACH)).toBe(0);
    expect(shadowStrength(-SHADOW_REACH / 2)).toBeCloseTo(0.5, 10);
    expect(shadowScale(0)).toBeLessThan(shadowScale(0.5));
  });

  it('弹起来的时候影子淡一点，落定时回到全实', () => {
    const { bounce, settle } = ENDING_TIMING.period;

    expect(shadowStrength(periodOffset(bounce))).toBeLessThan(1);
    expect(shadowStrength(periodOffset(settle))).toBe(1);
  });
});

describe('下面三样', () => {
  it('各自的段开始前没出现，段结束时出全', () => {
    for (const span of FOOTER) {
      expect(footerShown(span.start, span)).toBe(0);
      expect(footerShown(span.end, span)).toBe(1);
      expect(footerShown(1, span)).toBe(1);
    }
  });

  it('句号落定之前，三样都还没出现', () => {
    for (const span of FOOTER) {
      expect(footerShown(ENDING_TIMING.period.settle, span)).toBe(0);
    }
  });

  it('出现时往上走的距离不大', () => {
    expect(FOOTER_RISE).toBeGreaterThan(0);
    expect(FOOTER_RISE).toBeLessThanOrEqual(40);
  });
});

describe('手机（#101）：落多高、弹多高、影子多近、往上走多少', () => {
  it('桌面照旧：720、44、360、24；不给 drop 和给桌面的一样', () => {
    expect(ENDING_DESKTOP).toEqual({
      fall: PERIOD_FALL,
      bounce: PERIOD_BOUNCE,
      shadowReach: SHADOW_REACH,
      footerRise: FOOTER_RISE,
    });
    for (const progress of [0.3, 0.45, 0.55, 0.58, 0.7]) {
      expect(periodDrop(progress, ENDING_DESKTOP)).toBe(periodOffset(progress));
    }
  });

  it('手机：落下高度是屏高的 0.8（量不到按 844），弹起高度和影子的范围按句号直径 56 ÷ 186 换算，往上走 16', () => {
    expect(endingPhone(844).fall).toBeCloseTo(675.2, 6);
    expect(endingPhone(664).fall).toBeCloseTo(531.2, 6);
    expect(endingPhone(0).fall).toBeCloseTo(675.2, 6);
    const phone = endingPhone(844);
    expect(phone.bounce).toBeCloseTo((PERIOD_BOUNCE * 56) / 186, 6);
    expect(phone.shadowReach).toBeCloseTo((SHADOW_REACH * 56) / 186, 6);
    expect(phone.footerRise).toBe(16);
    // 离地 shadowReach 以上没有影子
    expect(shadowStrength(-phone.shadowReach, phone.shadowReach)).toBe(0);
    expect(shadowStrength(0, phone.shadowReach)).toBe(1);
  });
});
