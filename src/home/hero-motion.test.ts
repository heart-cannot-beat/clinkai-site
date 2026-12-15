import { describe, expect, it } from 'vitest';
import {
  appearAt,
  approach,
  COLLAPSE_START,
  counterText,
  dotTarget,
  dotTransform,
  EXPLODE_END,
  layerAt,
  legendProgress,
  MOTION,
  platePose,
  plateTransform,
  STILL_POSE,
  stackTarget,
  stackTransform,
  LAYER_COUNT,
  phonePlateXs,
  phoneReach,
  pullAt,
  smooth,
  stackTurn,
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

  it('整摞的姿态就是静态帧的 rotateX(58deg) rotateZ(-42deg) scale(1.36)，层间距 72；动效版前面多一层透视（#62）', () => {
    expect(exploded).toEqual(STILL_POSE);
    expect(stackTransform(exploded)).toBe(
      'perspective(2720px) translateY(0px) rotateX(58deg) rotateZ(-42deg) scale(1.36)',
    );
  });

  it('每块板就是静态帧的 translateZ((i - 2.5) × 72px)', () => {
    for (let index = 0; index < 6; index++) {
      expect(plateTransform(platePose(index, exploded.gap, 0))).toBe(
        `translate3d(0px, 0px, ${(index - 2.5) * 72}px) scale(1)`,
      );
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
    expect(platePose(3, 72, 1).scale).toBeCloseTo(1.14, 6);
  });

  it('鼠标视差很轻：鼠标在窗口边上时，最多偏 6 度和 8 度', () => {
    const still = stackTarget(0.5, STILL_POINTER, 0);
    const corner = stackTarget(0.5, { x: 1, y: 1 }, 0);

    expect(corner.rotateX - still.rotateX).toBe(MOTION.tilt.x);
    expect(corner.rotateZ - still.rotateZ).toBe(MOTION.tilt.z);
  });
});

describe('抽板跟着滚动（F-02，#114）', () => {
  const SEGMENT = (COLLAPSE_START - EXPLODE_END) / LAYER_COUNT;
  /** 第 layer 段里走到 u（0 是开头的分界线，1 是结尾的分界线）时的进度 */
  const at = (layer: number, u: number) => EXPLODE_END + (layer + u) * SEGMENT;
  const pulls = (progress: number) =>
    Array.from({ length: LAYER_COUNT }, (_, index) => pullAt(progress, index));

  it('smooth(t) = 3t² − 2t³，t 先夹到 0 到 1', () => {
    expect(smooth(-1)).toBe(0);
    expect(smooth(0.5)).toBe(0.5);
    expect(smooth(0.25)).toBeCloseTo(3 * 0.0625 - 2 * 0.015625, 12);
    expect(smooth(2)).toBe(1);
  });

  it('每一层的分界线上：前一块推回、后一块抽出同时进行；前一块正好一半，后一块是一半 × 0.85（motion.md 的公式）', () => {
    for (let layer = 1; layer < LAYER_COUNT; layer++) {
      const boundary = at(layer, 0);
      expect(pullAt(boundary, layer - 1), `第 ${layer} 条分界线`).toBeCloseTo(
        0.5,
        9,
      );
      expect(pullAt(boundary, layer), `第 ${layer} 条分界线`).toBeCloseTo(
        0.425,
        9,
      );
      // 两块都在动：再往下滚一点，前一块更回去、后一块更出来
      const next = boundary + SEGMENT / 20;
      expect(pullAt(next, layer - 1)).toBeLessThan(0.5);
      expect(pullAt(next, layer)).toBeGreaterThan(0.425);
    }
  });

  it('一段里：抽满以后先到 0.85，正中间是 0.925，u = 0.7 时到 1；别的板都收着', () => {
    for (let layer = 0; layer < LAYER_COUNT; layer++) {
      expect(pullAt(at(layer, 0.3), layer)).toBeCloseTo(0.85, 9);
      expect(pullAt(at(layer, 0.5), layer)).toBeCloseTo(0.925, 9);
      expect(pullAt(at(layer, 0.7), layer)).toBeCloseTo(1, 9);
      // 点图例滚到的就是这一段的正中间
      expect(pullAt(legendProgress(layer), layer)).toBeCloseTo(0.925, 9);
      pulls(at(layer, 0.5)).forEach((pull, index) => {
        if (index !== layer) expect(pull, `第 ${index} 块`).toBe(0);
      });
    }
  });

  it('炸开之前、合成以后是 0：第一块从 u = −0.3（进度约 0.06）开始抽，最后一块推回到 u = 1.3（约 0.94）', () => {
    for (const p of [0, 0.03, at(0, -0.3), at(5, 1.3), 0.97, 1]) {
      expect(pulls(p), String(p)).toEqual([0, 0, 0, 0, 0, 0]);
    }
    expect(pullAt(EXPLODE_END, 0)).toBeCloseTo(0.425, 9);
    expect(pullAt(COLLAPSE_START, 5)).toBeCloseTo(0.5, 9);
  });

  it('0.1 到 0.9 之间每滚一小步（一段的 1/8，1440×900 上约 93 像素）都有板在动，单步最多挪 0.3 块，原来一步要跳一整块', () => {
    let biggest = 0;
    for (let step = 0; step < LAYER_COUNT * 8; step++) {
      const from = pulls(at(0, step / 8));
      const to = pulls(at(0, (step + 1) / 8));
      const moves = from.map((pull, index) => Math.abs(to[index]! - pull));
      // 最少的一步在最后一段 u 从 0.625 到 0.75（最远那一点前后），也还挪 0.008
      expect(Math.max(...moves), `第 ${step} 步`).toBeGreaterThan(0.005);
      biggest = Math.max(biggest, ...moves);
    }
    expect(biggest).toBeLessThan(0.3);
  });

  it('往回滚原样倒回去：同一个进度永远是同一个程度', () => {
    for (const p of [0.05, 0.13, 0.42, 0.77, 0.91]) {
      expect(pulls(p)).toEqual(pulls(p));
    }
  });

  it('整摞随滚动多转：0.1 是 −8 度，0.9 是 +8 度，中间匀速；之前、之后不变', () => {
    expect(stackTurn(0)).toBe(-8);
    expect(stackTurn(EXPLODE_END)).toBe(-8);
    expect(stackTurn(0.5)).toBeCloseTo(0, 9);
    expect(stackTurn(COLLAPSE_START)).toBeCloseTo(8, 9);
    expect(stackTurn(1)).toBe(8);
    expect(stackTurn(0.3) - stackTurn(0.2)).toBeCloseTo(2, 9);
  });
});

describe('进场（#66）', () => {
  it('不从上方飞下来：整摞在原地淡入，用 0.4 秒', () => {
    expect(appearAt(0)).toBe(0);
    expect(appearAt(0.2)).toBeCloseTo(0.5, 6);
    expect(appearAt(0.4)).toBe(1);
    expect(appearAt(60)).toBe(1);
  });

  it('板的位置和进场无关：只看层间距和抽出来多少', () => {
    expect(platePose(0, 72, 0).z).toBe(-2.5 * 72);
    expect(platePose(5, 72, 0).z).toBe(2.5 * 72);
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

describe('透视和黑点（#62）', () => {
  it('透视照小样的远近比例换算：2400 ×（280 × 1.36）÷（300 × 1.12）≈ 2720', () => {
    expect(MOTION.perspective).toBeCloseTo(2720, 6);
  });

  it('没有哪一层被抽出来时：停在最上面那块板正中，原大，比板高一点', () => {
    const pose = dotTarget(5, 72, 0, false);

    // 0 × 负数是 -0，加 0 化成 0 再比
    expect({ ...pose, x: pose.x + 0 }).toEqual({
      x: 0,
      y: 0,
      z: platePose(5, 72, 0).z + MOTION.dot.above,
      dx: 0,
      dy: 0,
      scale: 1,
    });
  });

  it('抽出某一层时：跟着那块板挪、比它高一点，挪到板的一角（小样的 96 换算到 280 的板上），缩成 0.6 倍', () => {
    const plate = platePose(2, 72, 1);
    const pose = dotTarget(2, 72, 1, true);

    expect(pose.x).toBe(plate.x);
    expect(pose.y).toBe(plate.y);
    expect(pose.z).toBeCloseTo(plate.z + MOTION.dot.above, 9);
    expect(pose.dx).toBeCloseTo(96 * (280 / 300), 9);
    expect(pose.dy).toBeCloseTo(-96 * (280 / 300), 9);
    expect(pose.scale).toBe(0.6);
  });

  it('黑点的变换和 CSS 一一对应', () => {
    expect(
      dotTransform({ x: 1, y: 2, z: 3.14159, dx: 4, dy: -5, scale: 0.6 }),
    ).toBe('translate3d(1px, 2px, 3.142px) translate(4px, -5px) scale(0.6)');
  });
});

describe('手机（P-02）：抽出来的板不超出屏幕左右两边', () => {
  // 静态帧那一刻的姿态（整摞不摆不浮）
  const pulled = () => ({ ...STILL_POSE });

  it('在屏幕里就不缩：屏幕够宽时是 1', () => {
    for (let index = 0; index < LAYER_COUNT; index += 1) {
      expect(phoneReach(index, pulled(), 1, 2000)).toBe(1);
    }
  });

  it('超出就按比例缩小，缩完四个角都在屏幕里（360、390、430 宽）', () => {
    for (const width of [360, 390, 430]) {
      for (let index = 0; index < LAYER_COUNT; index += 1) {
        const reach = phoneReach(index, pulled(), 1, width);
        expect(reach).toBeGreaterThanOrEqual(0);
        expect(reach).toBeLessThanOrEqual(1);
        const xs = phonePlateXs(index, pulled(), 1, reach, width);
        expect(
          Math.min(...xs),
          `${width} 宽第 ${index} 块`,
        ).toBeGreaterThanOrEqual(-0.01);
        expect(
          Math.max(...xs),
          `${width} 宽第 ${index} 块`,
        ).toBeLessThanOrEqual(width + 0.01);
      }
    }
  });

  it('不改方向：缩小以后的位置在没抽出来和抽满之间的那条直线上', () => {
    const plate = (reach: number) => platePose(0, STILL_POSE.gap, 1, reach);
    const half = plate(0.5);
    expect(half.x).toBeCloseTo(plate(1).x / 2, 6);
    expect(half.y).toBeCloseTo(plate(1).y / 2, 6);
    expect(plate(0)).toEqual(platePose(0, STILL_POSE.gap, 0));
  });

  it('没抽出来的不管', () => {
    expect(phoneReach(2, STILL_POSE, 0, 100)).toBe(1);
  });

  it('桌面照旧：reach 不给就是 1，板的样子和原来一样', () => {
    expect(platePose(3, 72, 0.6)).toEqual(platePose(3, 72, 0.6, 1));
  });
});
