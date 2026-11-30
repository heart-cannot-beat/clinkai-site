// 测试用：版本墙进场时，小样里一张小图的样子，和这里算出来的同一张，变成能逐项比的形状。
// 两份小样（design/motion/wall-prototype/、wall-renew-prototype/）进场用的是同一套飞法，
// wall-motion.test.ts 和 wall-renew-motion.test.ts 都从这里拿。

import { expect } from 'vitest';
import {
  flightTransform,
  keyVisualTransform,
  wallFrame,
  type WallMotionPlan,
} from './wall-motion';

/** 一张小图在某一刻的样子：看得见吗、透明度、变换里的数、模糊 */
export interface TileLook {
  hidden: boolean;
  opacity: number;
  transform: number[];
  blur: number;
}

/** 变换里的数，按顺序（函数名里的 3d 不算） */
export const numbers = (transform: string) =>
  (transform.match(/(?<=[(,\s])-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);

/** 小样的一张小图 */
export function prototypeTile(element: HTMLElement): TileLook {
  const { style } = element;
  const transform = style.transform;
  return {
    hidden: style.visibility === 'hidden',
    opacity: style.opacity === '' ? 1 : Number(style.opacity),
    // 小样落定时写 none，母版落定时写 translate3d(0px,0px,0) scale(1)：都当「不变」
    transform:
      transform === '' || transform === 'none'
        ? []
        : numbers(transform).join(',') === '0,0,0,1'
          ? []
          : numbers(transform),
    blur: Number(/blur\(([\d.]+)px\)/.exec(style.filter)?.[1] ?? 0),
  };
}

/** 这里算出来的同一张小图：index 是它在 40 格里的序号 */
export function siteTile(
  plan: WallMotionPlan,
  progress: number,
  index: number,
): TileLook {
  const frame = wallFrame(plan, progress);
  if (index === plan.keyVisual) {
    return {
      hidden: false,
      opacity: 1,
      transform: frame.keyVisual
        ? numbers(keyVisualTransform(frame.keyVisual))
        : [],
      blur: 0,
    };
  }
  const pose = frame.flights[plan.flights.findIndex((f) => f.tile === index)]!;
  if (pose.state === 'hidden') {
    return { hidden: true, opacity: 1, transform: [], blur: 0 };
  }
  if (pose.state === 'settled') {
    return { hidden: false, opacity: 1, transform: [], blur: 0 };
  }
  return {
    hidden: false,
    opacity: pose.opacity,
    transform: numbers(flightTransform(pose)),
    blur: Number(pose.blur.toFixed(1)),
  };
}

/** 两边的同一张小图：位置、倾斜、透明度、模糊都对得上 */
export function expectSameLook(
  actual: TileLook,
  expected: TileLook,
  where: string,
) {
  expect(actual.hidden, where).toBe(expected.hidden);
  if (expected.hidden) return;
  expect(actual.opacity, where).toBeCloseTo(expected.opacity, 3);
  expect(actual.blur, where).toBeCloseTo(expected.blur, 1);
  expect(actual.transform, where).toHaveLength(expected.transform.length);
  actual.transform.forEach((value, k) => {
    expect(value, `${where}，变换的第 ${k} 个数`).toBeCloseTo(
      expected.transform[k]!,
      2,
    );
  });
}
