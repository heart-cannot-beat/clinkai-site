import { describe, expect, it } from 'vitest';
import manifest from '../../design/assets/manifest.json';
import design from '../../design/screens/04-creators.html?raw';
import screenSource from './CreatorsScreen.astro?raw';
import {
  CENTER_FRAMES,
  CREATORS_TIMING,
  FEED_GAP,
  FEED_IMAGES,
  FEED_STRETCH,
  FEED_TRAVEL,
  feedOffset,
  feedTransform,
  MAIN_FRAME,
  MAIN_SIZE,
  overlayOpacity,
  PERIOD_BOUNCE,
  PERIOD_FALL,
  periodOffset,
  planFeed,
  SIDE_FRAMES,
  SIDE_SIZE,
  videoCued,
  type FeedColumn,
} from './creators-feed';

// 第 4 屏「一条流」的数和公式（M-05），对照 design/motion.md「04 达人：一条流」、工单 #35
// 和静态帧 design/screens/04-creators.html。这一屏没有小样。
// 写到页面上对不对、能不能倒回去，在 04-creators.scene.test.ts。

const CANVAS_HEIGHT = 900;
const steps = (from: number, to: number, count: number) =>
  Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

/** 设计稿里的每条视频（<figure>）：位置、大小、图 */
const designFigures = [
  ...design.matchAll(
    /<figure[^>]*left: (-?\d+)px; top: (-?\d+)px; width: (\d+)px; height: (\d+)px[^>]*>\s*<img src="\.\.\/assets\/img\/([^"]+)"/g,
  ),
].map(([, left, top, width, height, file]) => ({
  left: Number(left),
  top: Number(top),
  width: Number(width),
  height: Number(height),
  file: file!,
}));

/** 一格竖向拉长以后实际占的上下边 */
function extent(column: FeedColumn, top: number, offset: number) {
  const overhang = (column.height * (FEED_STRETCH - 1)) / 2;
  return {
    top: top + offset - overhang,
    bottom: top + offset + column.height + overhang,
  };
}

describe('静态帧的数照设计稿', () => {
  it('两侧四列、中间那列的两条、主视频：位置、大小、图都和设计稿一样，顺序也一样', () => {
    const site = [
      ...SIDE_FRAMES.map((frame) => ({ ...frame, ...SIDE_SIZE })),
      ...CENTER_FRAMES.map((frame) => ({ ...frame, ...MAIN_SIZE })),
      { ...MAIN_FRAME, ...MAIN_SIZE },
    ].map(({ left, top, width, height, file }) => ({
      left,
      top,
      width,
      height,
      file,
    }));

    expect(site).toEqual(designFigures);
  });

  it('同一列上下两条之间空 20px', () => {
    for (const column of planFeed()) {
      const tops = column.frames.map((frame) => frame.top);
      for (let i = 1; i < tops.length; i++) {
        expect(tops[i]! - tops[i - 1]!, `第 ${column.index} 列`).toBe(
          column.height + FEED_GAP,
        );
      }
    }
  });

  it('竖向拉长的倍数和 CreatorsScreen.astro 的样式是同一个', () => {
    expect(screenSource).toContain(`transform: scaleY(${FEED_STRETCH});`);
  });
});

describe('0 → 0.6：五列往上快刷，到 0.6 停在静态帧的位置', () => {
  const plan = planFeed();

  it('中间那列一共走约 4 个视频的高度', () => {
    const center = plan[MAIN_FRAME.column]!;

    expect(center.travel / MAIN_SIZE.height).toBeCloseTo(4, 2);
  });

  it('两侧四列各走 2.5 到 3.5 个视频的高度，互不相同', () => {
    const sides = plan.filter((column) => column.index !== MAIN_FRAME.column);
    const videos = sides.map((column) => column.travel / SIDE_SIZE.height);

    expect(sides).toHaveLength(4);
    for (const count of videos) {
      expect(count).toBeGreaterThanOrEqual(2.5);
      expect(count).toBeLessThanOrEqual(3.5);
    }
    expect(new Set(FEED_TRAVEL.filter((_, i) => i !== 2)).size).toBe(4);
  });

  it('进度 0 时每列在最下面，往上走，0.6 以及之后都正好是静态帧的位置', () => {
    for (const column of plan) {
      expect(feedOffset(column, 0)).toBe(column.travel);
      for (const progress of steps(0.6, 1, 40)) {
        expect(feedOffset(column, progress)).toBe(0);
      }
    }
  });

  it('越接近 0.6 越慢：每一步走的比上一步少，0.6 那一刻速度是 0', () => {
    for (const column of plan) {
      const offsets = steps(0, 0.6, 120).map((p) => feedOffset(column, p));
      const moves = offsets.slice(1).map((offset, i) => offsets[i]! - offset);

      for (let i = 1; i < moves.length; i++) {
        expect(moves[i]!).toBeGreaterThan(0);
        expect(moves[i]!).toBeLessThan(moves[i - 1]!);
      }
      expect(moves.at(-1)!).toBeLessThan(0.01);
    }
  });

  it('刷的过程中每一列都盖满画布：从上到下只露出格子之间那 20px 的空', () => {
    for (const column of plan) {
      const slots = [...column.fills, ...column.frames].sort(
        (a, b) => a.top - b.top,
      );
      for (const progress of steps(0, 0.6, 240)) {
        const offset = feedOffset(column, progress);
        let covered = 0;
        for (const slot of slots) {
          const { top, bottom } = extent(column, slot.top, offset);
          if (bottom <= 0 || top >= CANVAS_HEIGHT) continue;
          expect(
            top - covered,
            `第 ${column.index} 列，进度 ${progress}`,
          ).toBeLessThanOrEqual(FEED_GAP);
          covered = bottom;
        }
        expect(
          covered,
          `第 ${column.index} 列，进度 ${progress}`,
        ).toBeGreaterThanOrEqual(CANVAS_HEIGHT - FEED_GAP);
      }
    }
  });

  it('补的格子都用得上：进度 0 时都至少露出一点；再往上一格就永远看不见了', () => {
    for (const column of plan) {
      for (const fill of column.fills) {
        expect(extent(column, fill.top, column.travel).bottom).toBeGreaterThan(
          0,
        );
      }
      const next = column.fills.at(-1)!.top - column.pitch;

      expect(extent(column, next, column.travel).bottom).toBeLessThanOrEqual(0);
    }
  });
});

describe('补的内容：现有的 9 张达人画面轮流补，不加新图', () => {
  const plan = planFeed();
  const creatorFrames = manifest.assets
    .filter((asset) => asset.kind === 'creator-video-frame')
    .map((asset) => asset.file.split('/').pop()!);

  it('轮流用的 9 张就是图片清单里的 9 张达人画面，也正是这一屏已经用到的那几张', () => {
    const used = new Set(
      [...SIDE_FRAMES, ...CENTER_FRAMES, MAIN_FRAME].map((frame) => frame.file),
    );

    expect([...FEED_IMAGES].sort()).toEqual([...creatorFrames].sort());
    expect([...used].sort()).toEqual([...FEED_IMAGES].sort());
  });

  it('每一列补的格子按 9 张的顺序轮下去，同一列挨着的两格不重样', () => {
    for (const column of plan) {
      const files = [...column.fills]
        .reverse()
        .concat(column.frames)
        .map((slot) => slot.file);
      for (let i = 1; i < files.length; i++) {
        expect(files[i], `第 ${column.index} 列`).not.toBe(files[i - 1]);
      }
      const order = column.fills.map((fill) =>
        FEED_IMAGES.indexOf(fill.file as never),
      );
      for (let i = 1; i < order.length; i++) {
        expect(order[i]).toBe((order[i - 1]! + 1) % FEED_IMAGES.length);
      }
    }
  });

  it('中间那条的封面（ugc_pebble）不补进中间那列，别处也只补一次', () => {
    const fills = plan.flatMap((column) =>
      column.fills.map((fill) => ({ column: column.index, file: fill.file })),
    );
    const pebbles = fills.filter((fill) => fill.file === MAIN_FRAME.file);

    expect(pebbles).toHaveLength(1);
    expect(pebbles[0]!.column).not.toBe(MAIN_FRAME.column);
  });
});

describe('0.6 → 0.75：句号从上方落下，弹一次落定', () => {
  const { start, land, settle } = CREATORS_TIMING.period;

  it('0.6 之前整个在画布上面，看不见', () => {
    for (const progress of steps(0, start, 20)) {
      expect(periodOffset(progress)).toBe(-PERIOD_FALL);
    }
    // 静态帧里句号在 top 690、直径 170
    expect(690 + 170 - PERIOD_FALL).toBeLessThanOrEqual(0);
  });

  it('越落越快，第一次落地以后弹起来再落回去，只弹一次；0.75 以及之后落定在静态帧的位置', () => {
    const offsets = steps(start, settle, 300).map(periodOffset);
    const landings = offsets.filter(
      (offset, i) => offset === 0 && (i === 0 || offsets[i - 1] !== 0),
    );

    expect(landings).toHaveLength(2);
    expect(periodOffset(land)).toBe(0);
    expect(
      Math.min(
        ...offsets.filter((_, i) => steps(start, settle, 300)[i]! > land),
      ),
    ).toBeCloseTo(-PERIOD_BOUNCE, 0);
    for (const progress of steps(settle, 1, 20)) {
      expect(periodOffset(progress)).toBe(0);
    }

    const falling = steps(start, land, 60).map(periodOffset);
    const moves = falling.slice(1).map((offset, i) => offset - falling[i]!);
    for (let i = 1; i < moves.length; i++) {
      expect(moves[i]!).toBeGreaterThan(moves[i - 1]!);
    }
  });

  it('句号落下的这一段，五列已经停住了', () => {
    for (const column of planFeed()) {
      expect(feedOffset(column, start)).toBe(0);
    }
  });
});

describe('0.75 → 1：贴纸和账号名出现，中间那条从头播放', () => {
  it('0.75 之前看不见；贴纸先出来，账号名随后；之后一直在', () => {
    const { sticker, handle } = CREATORS_TIMING;
    for (const progress of steps(0, 0.75, 30)) {
      expect(overlayOpacity(progress, sticker)).toBe(0);
      expect(overlayOpacity(progress, handle)).toBe(0);
    }
    expect(sticker.start).toBe(0.75);
    expect(handle.start).toBeGreaterThan(sticker.start);
    for (const progress of steps(handle.end, 1, 20)) {
      expect(overlayOpacity(progress, sticker)).toBe(1);
      expect(overlayOpacity(progress, handle)).toBe(1);
    }
  });

  it('过了 0.75 才播，往回滚过 0.75 就不播', () => {
    expect(videoCued(0)).toBe(false);
    expect(videoCued(0.7499)).toBe(false);
    expect(videoCued(0.75)).toBe(true);
    expect(videoCued(1)).toBe(true);
  });
});

describe('写到页面上的 transform', () => {
  it('两侧和中间那列别的视频带着竖向拉长，主视频和句号不带', () => {
    expect(feedTransform(12.345, true)).toBe(
      `translate3d(0, 12.35px, 0) scaleY(${FEED_STRETCH})`,
    );
    expect(feedTransform(-900, false)).toBe('translate3d(0, -900.00px, 0)');
  });
});
