import { describe, expect, it } from 'vitest';
import { LAYER_ROWS, ROW_FADE, rowLight } from './layers-motion';

// 第 5 屏每一行亮多少（M-06）：design/motion.md「05 其余四层：只有字」——
// 四行平分进度，从上到下依次亮起，当前行实色、其余三成，换行时用很短的过渡；进度 0 是静态帧（第一行亮）。

const lights = (progress: number) =>
  Array.from({ length: LAYER_ROWS }, (_, index) => rowLight(progress, index));

/** 0 到 1 之间每隔 0.001 取一个进度 */
const STEPS = Array.from({ length: 1001 }, (_, step) => step / 1000);

describe('第 5 屏：四行依次亮起', () => {
  it('四行', () => {
    expect(LAYER_ROWS).toBe(4);
  });

  it('进度 0 就是静态帧：第一行亮，其余三行暗', () => {
    expect(lights(0)).toEqual([1, 0, 0, 0]);
  });

  it('进度平分成四段，每段中间只有那一行亮', () => {
    expect(lights(0.125)).toEqual([1, 0, 0, 0]);
    expect(lights(0.375)).toEqual([0, 1, 0, 0]);
    expect(lights(0.625)).toEqual([0, 0, 1, 0]);
    expect(lights(0.875)).toEqual([0, 0, 0, 1]);
  });

  it('进度 1：最后一行（结论）亮，其余暗', () => {
    expect(lights(1)).toEqual([0, 0, 0, 1]);
  });

  it('换行的过渡很短：只在交界前后各 ROW_FADE / 2 里，交界正中两行各一半', () => {
    expect(ROW_FADE).toBeLessThanOrEqual(0.05);
    for (const boundary of [1, 2, 3]) {
      const at = boundary / LAYER_ROWS;
      const before = boundary - 1;

      expect(lights(at - ROW_FADE / 2)[before]).toBeCloseTo(1, 10);
      expect(lights(at + ROW_FADE / 2)[boundary]).toBeCloseTo(1, 10);
      expect(lights(at)[before]).toBeCloseTo(0.5, 10);
      expect(lights(at)[boundary]).toBeCloseTo(0.5, 10);
    }
  });

  it('任何进度：四行加起来是一行的亮度，每一行都在 0 到 1 之间', () => {
    for (const progress of STEPS) {
      const row = lights(progress);
      const total = row.reduce((sum, light) => sum + light, 0);

      expect(total, `进度 ${progress}`).toBeCloseTo(1, 10);
      for (const light of row) {
        expect(light).toBeGreaterThanOrEqual(0);
        expect(light).toBeLessThanOrEqual(1);
      }
    }
  });

  it('往下滚，亮的位置只往下走：每一行先亮起再暗下去，不会反复', () => {
    for (let index = 0; index < LAYER_ROWS; index += 1) {
      const series = STEPS.map((progress) => rowLight(progress, index));
      const peak = series.lastIndexOf(Math.max(...series));
      for (let step = 1; step < series.length; step += 1) {
        if (step <= peak) {
          expect(series[step]!).toBeGreaterThanOrEqual(series[step - 1]!);
        } else {
          expect(series[step]!).toBeLessThanOrEqual(series[step - 1]!);
        }
      }
    }
  });

  it('只是进度的函数：同一个进度永远是同一个样子，往回滚原样倒回去', () => {
    const forward = STEPS.map(lights);
    const backward = [...STEPS].reverse().map(lights).reverse();

    expect(backward).toEqual(forward);
  });

  it('滚过头（进度超出 0 到 1）时停在两头', () => {
    expect(lights(-0.2)).toEqual(lights(0));
    expect(lights(1.2)).toEqual(lights(1));
  });

  it('没有的行：报错', () => {
    expect(() => rowLight(0, 4)).toThrow('第 4 行');
    expect(() => rowLight(0, -1)).toThrow();
  });
});
