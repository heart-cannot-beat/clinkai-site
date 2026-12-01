import { describe, expect, it } from 'vitest';
import { reelOffset } from './hero-live';
import { MOTION } from './hero-motion';

// 首屏达人板往上滑（#64）的位置公式：按板高算，0 在板上，1 在板下面，-1 在板上面。
// 页面上的样子在 hero-stage.test.ts。

const COUNT = 4;
/** 第 seconds 秒时四位达人各在哪（-0 化成 0 再比） */
const at = (seconds: number) =>
  Array.from(
    { length: COUNT },
    (_, index) =>
      Math.round((reelOffset(index, seconds, COUNT) + 0) * 1e6) / 1e6,
  );
/** 0 到 20 秒，每秒 60 帧 */
const FRAMES = Array.from({ length: 20 * 60 + 1 }, (_, frame) => frame / 60);

describe('达人板往上滑（#64）', () => {
  it('一开始第一位就在板上，其余几位在板下面等着', () => {
    expect(at(0)).toEqual([0, 1, 1, 1]);
    expect(at(1.99)).toEqual([0, 1, 1, 1]);
  });

  it('每 2 秒换一位，用 0.6 秒滑完：下一位从下沿滑上来，上一位往上滑出去', () => {
    expect(MOTION.live.reelSlide).toBe(0.6);
    expect(at(2)).toEqual([0, 1, 1, 1]);
    expect(at(2.3)).toEqual([-0.5, 0.5, 1, 1]);
    expect(at(2.6)).toEqual([-1, 0, 1, 1]);
    expect(at(3.99)).toEqual([-1, 0, 1, 1]);
    expect(at(4.6)).toEqual([1, -1, 0, 1]);
  });

  it('两头慢、中间快', () => {
    const moved = (from: number, to: number) => at(from)[1]! - at(to)[1]!;

    expect(moved(2, 2.1)).toBeLessThan(moved(2.25, 2.35));
    expect(moved(2.5, 2.6)).toBeLessThan(moved(2.25, 2.35));
  });

  it('轮完一圈，第一位接着从下沿滑上来，不往回倒', () => {
    expect(at(8.3)).toEqual([0.5, 1, 1, -0.5]);
    expect(at(8.6)).toEqual([0, 1, 1, -1]);
  });

  it('画面只往上走：一层往下挪，只会是从板上面跳到板下面，那时整层都在板外', () => {
    for (let index = 0; index < COUNT; index++) {
      for (let frame = 1; frame < FRAMES.length; frame++) {
        const before = reelOffset(index, FRAMES[frame - 1]!, COUNT);
        const after = reelOffset(index, FRAMES[frame]!, COUNT);
        if (after > before) {
          expect(
            [before, after],
            `第 ${index} 位，${FRAMES[frame]} 秒`,
          ).toEqual([-1, 1]);
        }
      }
    }
  });

  it('板一直被铺满：板上要么正好一层，要么两层首尾相接', () => {
    for (const seconds of FRAMES) {
      const onPlate = at(seconds).filter((y) => Math.abs(y) < 1);
      if (onPlate.length === 1) {
        expect(onPlate[0], `${seconds} 秒`).toBe(0);
      } else {
        expect(onPlate, `${seconds} 秒`).toHaveLength(2);
        expect(
          Math.abs(onPlate[0]! - onPlate[1]!),
          `${seconds} 秒`,
        ).toBeCloseTo(1, 5);
      }
    }
  });
});
