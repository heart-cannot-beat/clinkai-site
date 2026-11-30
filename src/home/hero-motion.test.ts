import { describe, expect, it } from 'vitest';
import {
  approach,
  COLLAPSE_START,
  counterText,
  EXPLODE_END,
  introAt,
  layerAt,
  legendProgress,
  MOTION,
  plateCorner,
  platePose,
  plateTransform,
  type PlatePose,
  STILL,
  STILL_POSE,
  stackTarget,
  stackTransform,
  type StackPose,
} from './hero-motion';

// 首屏动效的数和公式（M-02）。画面上的效果在 hero-stage.test.ts，录屏在 PR 里。

const STILL_POINTER = { x: 0, y: 0 };

describe('进度怎么分段', () => {
  it('0.1 之前还没炸开、0.9 以后合成一块：没有哪一层被抽出来', () => {
    for (const p of [0, 0.05, 0.0999, 0.9, 0.95, 1]) {
      expect(layerAt(p), String(p)).toBe(-1);
    }
  });

  it('0.1 到 0.9 平分成六段，从 01 策略到 06 结论', () => {
    const span = (COLLAPSE_START - EXPLODE_END) / 6;
    for (let layer = 0; layer < 6; layer++) {
      const start = EXPLODE_END + layer * span;
      expect(layerAt(start + 1e-9), `第 ${layer} 段开头`).toBe(layer);
      expect(layerAt(start + span - 1e-9), `第 ${layer} 段末尾`).toBe(layer);
    }
  });

  it('点图例某一行，滚到的进度正好在那一层的段里', () => {
    for (let layer = 0; layer < 6; layer++) {
      expect(layerAt(legendProgress(layer))).toBe(layer);
    }
  });

  it('计数是两位数：01 / 06 到 06 / 06', () => {
    expect(counterText(0)).toBe('01 / 06');
    expect(counterText(5)).toBe('06 / 06');
  });
});

describe('炸开以后和静态帧对上', () => {
  const exploded = stackTarget(EXPLODE_END, STILL_POINTER, 0);

  it('整摞的姿态就是静态帧的 rotateX(58deg) rotateZ(-42deg) scale(1.36)，层间距 72', () => {
    expect(exploded).toEqual(STILL_POSE);
    expect(stackTransform(exploded)).toBe(
      'translateY(0px) rotateX(58deg) rotateZ(-42deg) scale(1.36)',
    );
  });

  it('每块板就是静态帧的 translateZ((i - 2.5) × 72px)', () => {
    for (let index = 0; index < 6; index++) {
      expect(plateTransform(platePose(index, exploded.gap, 0, 1))).toBe(
        `translate3d(0px, 0px, ${(index - 2.5) * 72}px) scale(1)`,
      );
    }
  });

  it('六块板的左角在画布上排成一列：x 都一样，上下相隔 72 × sin 58°（约 61），和图例的行距一致', () => {
    const corners = [0, 1, 2, 3, 4, 5].map((index) =>
      plateCorner(STILL_POSE, platePose(index, STILL.gap, 0, 1)),
    );
    const step = 72 * Math.sin((58 * Math.PI) / 180);

    expect(corners[5]!.x).toBeCloseTo(451.1, 1);
    expect(corners[5]!.y).toBeCloseTo(249.9, 1);
    for (let index = 0; index < 5; index++) {
      expect(corners[index]!.x).toBeCloseTo(corners[5]!.x, 6);
      expect(corners[index]!.y - corners[index + 1]!.y).toBeCloseTo(step, 6);
    }
  });
});

describe('一摞的几个状态', () => {
  it('进度 0：叠在一起，层间距是炸开时的 14/58', () => {
    const stacked = stackTarget(0, STILL_POINTER, 0);

    expect(stacked.gap).toBeCloseTo((72 * 14) / 58, 6);
    expect(stacked.rotateX).toBe(58);
    expect(stacked.rotateZ).toBe(-42);
  });

  it('进度 1：合成一块并转正，整摞再放大 1.35 倍', () => {
    const merged = stackTarget(1, STILL_POINTER, 0);

    expect(merged.gap).toBe(0);
    expect(merged.rotateX).toBe(0);
    expect(merged.rotateZ).toBe(0);
    expect(merged.scale).toBeCloseTo(1.36 * 1.35, 6);
  });

  it('同一个进度永远是同一个姿态：往回滚能原样倒回去', () => {
    for (const p of [0, 0.03, 0.1, 0.42, 0.89, 0.93, 1]) {
      expect(stackTarget(p, STILL_POINTER, 0)).toEqual(
        stackTarget(p, STILL_POINTER, 0),
      );
    }
  });

  it('被抽出来的那一块放大约 14%', () => {
    expect(platePose(3, 72, 1, 1).scale).toBeCloseTo(1.14, 6);
  });

  it('鼠标视差很轻：鼠标在窗口边上时，最多偏 6 度和 8 度', () => {
    const still = stackTarget(0.5, STILL_POINTER, 0);
    const corner = stackTarget(0.5, { x: 1, y: 1 }, 0);

    expect(corner.rotateX - still.rotateX).toBe(MOTION.tilt.x);
    expect(corner.rotateZ - still.rotateZ).toBe(MOTION.tilt.z);
  });
});

describe('进场', () => {
  it('六块板从下往上依次落下：第一块 0.25 秒开始，每块晚 0.16 秒，各用 0.7 秒', () => {
    expect(introAt(0.25, 0)).toBe(0);
    expect(introAt(0.95, 0)).toBe(1);
    expect(introAt(0.25 + 0.16 * 5, 5)).toBe(0);
    expect(introAt(0.25 + 0.16 * 5 + 0.35, 5)).toBeCloseTo(0.5, 6);
  });

  it('还没开始落的板在上方，落定以后回到原位', () => {
    expect(platePose(0, 72, 0, 0).z - platePose(0, 72, 0, 1).z).toBe(
      MOTION.dropZ,
    );
  });
});

describe('跟随', () => {
  it('按时间算：一帧 1/60 秒时和小样一样，走完剩下的 10%', () => {
    expect(approach(0, 100, 0.1, 1 / 60)).toBeCloseTo(10, 6);
  });

  it('帧率不同，走同样长的时间到同一个地方', () => {
    let at60 = 0;
    for (let frame = 0; frame < 60; frame++)
      at60 = approach(at60, 1, 0.1, 1 / 60);
    let at120 = 0;
    for (let frame = 0; frame < 120; frame++) {
      at120 = approach(at120, 1, 0.1, 1 / 120);
    }

    expect(at120).toBeCloseTo(at60, 9);
  });
});

// 用 4×4 矩阵照 CSS 的规则把变换一层层乘起来，和 projectPoint 手推的公式对照
type Matrix = number[]; // 列优先，和 CSS 的 matrix3d 一样

function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Array<number>(16).fill(0);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 4; k++) {
        out[column * 4 + row]! += a[k * 4 + row]! * b[column * 4 + k]!;
      }
    }
  }
  return out;
}

const identity = (): Matrix => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const translate = (x: number, y: number, z: number): Matrix => [
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  x,
  y,
  z,
  1,
];
const scale = (sx: number, sy: number, sz: number): Matrix => [
  sx,
  0,
  0,
  0,
  0,
  sy,
  0,
  0,
  0,
  0,
  sz,
  0,
  0,
  0,
  0,
  1,
];
const rad = (degrees: number) => (degrees * Math.PI) / 180;
const rotateX = (degrees: number): Matrix => {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
};
const rotateZ = (degrees: number): Matrix => {
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
};
const chain = (...matrices: Matrix[]) => matrices.reduce(multiply, identity());

function cssCorner(stack: StackPose, plate: PlatePose) {
  const m = chain(
    translate(STILL.center.x, STILL.center.y, 0),
    translate(0, stack.lift, 0),
    rotateX(stack.rotateX),
    rotateZ(stack.rotateZ),
    scale(stack.scale, stack.scale, 1),
    translate(plate.x, plate.y, plate.z),
    scale(plate.scale, plate.scale, 1),
  );
  const [u, v] = [-STILL.size / 2, -STILL.size / 2];
  return {
    x: m[0]! * u + m[4]! * v + m[12]!,
    y: m[1]! * u + m[5]! * v + m[13]!,
  };
}

describe('板的左角：手推的公式和 CSS 的矩阵算出来一样', () => {
  const poses: [StackPose, PlatePose][] = [
    [STILL_POSE, platePose(5, 72, 0, 1)],
    [stackTarget(0.37, { x: 0.4, y: -0.8 }, 2.3), platePose(2, 72, 0.6, 1)],
    [stackTarget(0.04, { x: -1, y: 1 }, 0.7), platePose(0, 30, 0, 0.4)],
    [stackTarget(0.95, { x: 0.2, y: 0.1 }, 9), platePose(4, 10, 0.1, 1)],
  ];

  it.each(poses)('姿态 %#', (stack, plate) => {
    const ours = plateCorner(stack, plate);
    const css = cssCorner(stack, plate);

    expect(ours.x).toBeCloseTo(css.x, 9);
    expect(ours.y).toBeCloseTo(css.y, 9);
  });
});
