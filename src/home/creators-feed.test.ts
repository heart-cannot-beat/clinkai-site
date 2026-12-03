import { describe, expect, it } from 'vitest';
import manifest from '../../design/assets/manifest.json';
import design from '../../design/screens/04-creators.html?raw';
import phoneShort from '../../design/screens-mobile/04-creators-664.html?raw';
import phoneTall from '../../design/screens-mobile/04-creators.html?raw';
import screenSource from './CreatorsScreen.astro?raw';
import {
  CENTER_FRAMES,
  CREATORS_TIMING,
  FEED_DRIFT,
  FEED_GAP,
  FEED_IMAGES,
  FEED_STRETCH,
  FEED_TRAVEL,
  feedLoop,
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
  slotOffset,
  videoCued,
  type FeedColumn,
  PHONE_CENTER_FRAMES,
  PHONE_FEED_IMAGES,
  PHONE_LEFT_FRAMES,
  PHONE_MAIN_FRAME,
  PHONE_RIGHT_FRAMES,
  phonePeriodDrop,
  planPhoneFeed,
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

  it('补的格子都用得上：进度 0 时都至少露出一点；再往上补，只为首尾接上的地方不重样（#68）', () => {
    for (const column of plan) {
      const seen = column.fills.filter(
        (fill) => extent(column, fill.top, column.travel).bottom > 0,
      );
      const extra = column.fills.slice(seen.length);
      // 露出来的在前面，多补的接在后面
      expect(column.fills.slice(0, seen.length)).toEqual(seen);
      if (FEED_DRIFT[column.index] === 0) expect(extra).toEqual([]);
      // 多补的格子少一格，首尾接上的地方就重样了
      for (let count = seen.length; count < column.fills.length; count++) {
        expect(column.fills[count - 1]!.file).toBe(column.frames.at(-1)!.file);
      }
    }
  });
});

describe('两侧那两格视频（#78，12-02 起）', () => {
  const videoFrames = SIDE_FRAMES.filter((frame) => frame.video);
  const plan = planFeed();

  it('左二列（左 150、上 373）是唇釉 creator-zhuhong，右二列最上面那格（左 990、上 -60）是护肤 creator-dew', () => {
    expect(
      videoFrames.map(({ column, left, top, video }) => ({
        column,
        left,
        top,
        video,
      })),
    ).toEqual([
      { column: 1, left: 150, top: 373, video: 'creator-zhuhong' },
      { column: 3, left: 990, top: -60, video: 'creator-dew' },
    ]);
  });

  it('设计稿里这两格也是视频：webm 在前、mp4 在后；封面图就是图片清单里登记的那张', () => {
    for (const frame of videoFrames) {
      const figure =
        new RegExp(
          `<figure[^>]*left: ${frame.left}px; top: ${frame.top}px;[^>]*>[\\s\\S]*?</figure>`,
        ).exec(design)?.[0] ?? '';
      const sources = [
        ...figure.matchAll(/<source src="[^"]*\/([^/"]+)"/g),
      ].map((match) => match[1]);

      expect(sources).toEqual([`${frame.video}.webm`, `${frame.video}.mp4`]);
      for (const source of sources) {
        const asset = manifest.assets.find(
          (entry) => entry.file === `video/${source}`,
        );
        expect(asset?.usedIn).toContain('04-creators');
        expect(asset && 'poster' in asset ? asset.poster : '').toBe(
          `img/${frame.file}`,
        );
      }
    }
  });

  it('每刷一圈，这两列各出现一次自己的视频格：补的格子里没有视频，别的列也没有', () => {
    for (const column of plan) {
      const videos = column.frames.filter((slot) =>
        videoFrames.some((frame) => frame.file === slot.file),
      );
      expect(videos, `第 ${column.index} 列`).toHaveLength(
        [1, 3].includes(column.index) ? 1 : 0,
      );
      for (const fill of column.fills) {
        expect(videoFrames.map((frame) => frame.file)).not.toContain(fill.file);
      }
    }
  });
});

describe('补的内容：这一屏已有的 8 张静态达人画面轮流补，不加新图', () => {
  const plan = planFeed();

  it('轮流用的 8 张就是图片清单里登记用在这一屏的达人画面，去掉两格视频的封面；也正是这一屏的静态格子用到的那几张', () => {
    const listed = manifest.assets
      .filter(
        (asset) =>
          asset.kind === 'creator-video-frame' &&
          asset.usedIn.includes('04-creators'),
      )
      .map((asset) => asset.file.split('/').pop()!);
    const posters = SIDE_FRAMES.filter((frame) => frame.video).map(
      (frame) => frame.file,
    );
    const stills = new Set(
      [...SIDE_FRAMES, ...CENTER_FRAMES, MAIN_FRAME]
        .filter((frame) => !frame.video)
        .map((frame) => frame.file),
    );

    expect(FEED_IMAGES).toHaveLength(8);
    expect([...FEED_IMAGES].sort()).toEqual(
      listed.filter((file) => !posters.includes(file)).sort(),
    );
    expect([...stills].sort()).toEqual([...FEED_IMAGES].sort());
    // 12-02 起这一屏不用 ugc2_dew 了
    expect(FEED_IMAGES).not.toContain('ugc2_dew.jpg');
  });

  it('每一列补的格子按 8 张的顺序轮下去，同一列挨着的两格不重样', () => {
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

describe('两侧四列一直慢慢往上刷（#68）', () => {
  const plan = planFeed();
  const sides = plan.filter((column) => FEED_DRIFT[column.index] !== 0);
  /** 0 到 120 秒，每秒 30 帧 */
  const seconds = steps(0, 120, 120 * 30);
  /** 这一列每一格在这个进度、这一秒的顶边，从上往下排好 */
  const tops = (column: FeedColumn, progress: number, at: number) =>
    [...column.fills, ...column.frames]
      .map((slot) => slot.top + slotOffset(column, slot.top, progress, at))
      .sort((a, b) => a - b);

  it('两侧四列每秒往上走 40 到 56 像素，各不相同；中间那列不走', () => {
    expect(sides.map((column) => column.index)).toEqual([0, 1, 3, 4]);
    const speeds = sides.map((column) => FEED_DRIFT[column.index]);
    for (const speed of speeds) {
      expect(speed).toBeGreaterThanOrEqual(40);
      expect(speed).toBeLessThanOrEqual(56);
    }
    expect(new Set(speeds).size).toBe(4);
    expect(FEED_DRIFT[MAIN_FRAME.column]).toBe(0);
  });

  it('时间 0 时和原来一样：画布上看得见的格子都只按进度错开', () => {
    for (const column of plan) {
      for (const progress of steps(0, 1, 50)) {
        const offset = feedOffset(column, progress);
        for (const slot of [...column.fills, ...column.frames]) {
          const moved = slotOffset(column, slot.top, progress, 0);
          const { top, bottom } = extent(column, slot.top, moved);
          if (bottom > 0 && top < CANVAS_HEIGHT) expect(moved).toBe(offset);
        }
      }
    }
  });

  it('中间那列和时间无关：0.6 以后停在静态帧的位置', () => {
    const center = plan[MAIN_FRAME.column]!;
    for (const at of [0, 7, 60, 3600]) {
      expect(slotOffset(center, MAIN_FRAME.top, 0.8, at)).toBe(0);
      expect(slotOffset(center, MAIN_FRAME.top, 0.3, at)).toBe(
        feedOffset(center, 0.3),
      );
    }
  });

  it('句号落下以后也在走：每秒往上走 FEED_DRIFT 那么多', () => {
    for (const column of sides) {
      const top = column.frames[0]!.top;
      const step =
        slotOffset(column, top, 1, 1) - slotOffset(column, top, 1, 0);
      expect(step).toBeCloseTo(-FEED_DRIFT[column.index], 9);
    }
  });

  it('刷不完：任何时候每一列都盖满画布，格子之间只空 20px，进度不管是多少', () => {
    for (const column of sides) {
      for (const progress of [0, 0.3, 0.6, 1]) {
        for (const at of seconds.filter((_, i) => i % 7 === 0)) {
          const all = tops(column, progress, at);
          for (let i = 1; i < all.length; i++) {
            expect(all[i]! - all[i - 1]!).toBeCloseTo(column.pitch, 6);
          }
          const label = `第 ${column.index} 列，进度 ${progress}，${at} 秒`;
          expect(extent(column, all[0]!, 0).top, label).toBeLessThanOrEqual(0);
          expect(
            extent(column, all.at(-1)!, 0).bottom,
            label,
          ).toBeGreaterThanOrEqual(CANVAS_HEIGHT);
        }
      }
    }
  });

  it('只往上走：一格往下挪，只会是走出画布上沿的那一下整圈接到画布下面', () => {
    for (const column of sides) {
      const loop = feedLoop(column);
      for (const slot of [...column.fills, ...column.frames]) {
        for (let i = 1; i < seconds.length; i++) {
          const before =
            slot.top + slotOffset(column, slot.top, 1, seconds[i - 1]!);
          const after = slot.top + slotOffset(column, slot.top, 1, seconds[i]!);
          if (after <= before) continue;
          const label = `第 ${column.index} 列，${seconds[i]} 秒`;
          // 不接的话这一帧本该在的地方：已经整个在画布上面了
          expect(extent(column, after - loop, 0).bottom, label).toBeLessThan(0);
          // 接过去以后整个在画布下面
          expect(extent(column, after, 0).top, label).toBeGreaterThan(
            CANVAS_HEIGHT,
          );
        }
      }
    }
  });

  it('一圈里挨着的两格不重样，首尾接上的地方也一样', () => {
    for (const column of sides) {
      const files = [...column.fills]
        .reverse()
        .concat(column.frames)
        .map((slot) => slot.file);
      for (let i = 0; i < files.length; i++) {
        expect(files[i], `第 ${column.index} 列`).not.toBe(
          files[(i + 1) % files.length],
        );
      }
      expect(feedLoop(column)).toBe(files.length * column.pitch);
    }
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

describe('手机（#99）：三列照桌面跟着滚动', () => {
  it('三列的位置和 844、664 两帧的设计稿一样', () => {
    const at = (html: string, left: number, top: number) =>
      expect(html).toContain(`left: ${left}px; top: ${top}px;`);
    for (const frame of PHONE_LEFT_FRAMES) {
      at(phoneTall, -150, frame.top);
      at(phoneShort, -131, frame.short);
    }
    for (const frame of PHONE_RIGHT_FRAMES) {
      at(phoneTall, 344, frame.top);
      at(phoneShort, 325, frame.short);
    }
    for (const frame of [...PHONE_CENTER_FRAMES, PHONE_MAIN_FRAME]) {
      at(phoneTall, 55, frame.top);
      at(phoneShort, 77, frame.short);
    }
  });

  it('快刷各走 3.5、4、3.25 个视频的高度（桌面的左二、中间、右二列）；两侧和桌面那一列一样多少秒走过一条，中间不走', () => {
    const plan = planPhoneFeed(0, 0);
    expect(plan.map((column) => column.travel)).toEqual([
      3.5 * 348,
      4 * 498,
      3.25 * 348,
    ]);
    expect(plan.map((column) => column.pitch)).toEqual([358, 510, 358]);
    expect(plan[1]!.drift).toBe(0);
    // 桌面左二列每秒 56、右二列 52，一格（533 + 20）走多少秒，手机上（348 + 10）也一样
    expect(plan[0]!.pitch / plan[0]!.drift).toBeCloseTo(553 / 56, 6);
    expect(plan[2]!.pitch / plan[2]!.drift).toBeCloseTo(553 / 52, 6);
  });

  it('往上补的格子：只用手机那一份已有的图，同一列挨着的不重样，首尾相接的地方也不重样；补到进度 0 时盖满屏幕上沿', () => {
    for (const u of [0, 1]) {
      for (const column of planPhoneFeed(u, 0)) {
        const cells = [...column.fills].reverse().concat(column.frames);
        for (const fill of column.fills) {
          expect(PHONE_FEED_IMAGES).toContain(fill.file);
        }
        cells.slice(1).forEach((cell, i) => {
          expect(cell.file, `第 ${column.index} 列`).not.toBe(cells[i]!.file);
        });
        if (column.drift) {
          expect(column.fills.at(-1)!.file).not.toBe(
            column.frames.at(-1)!.file,
          );
        }
        expect(column.fills.at(-1)!.top + column.travel).toBeLessThanOrEqual(0);
      }
    }
  });

  it('矮屏（664）：中间那列 236×420、间距 430；补的格子记着 844、664 两帧的离顶，现在的离顶在两者之间', () => {
    const short = planPhoneFeed(1, 0);
    expect(short[1]!.height).toBe(420);
    expect(short[1]!.pitch).toBe(430);
    const middle = planPhoneFeed(0.5, 0);
    for (const column of middle) {
      for (const fill of column.fills) {
        expect(fill.top).toBeCloseTo((fill.tall + fill.short) / 2, 6);
      }
    }
    // 比 844 高：整列往下挪 dy
    expect(planPhoneFeed(0, 44)[0]!.frames[0]!.top).toBe(-60 + 44);
  });

  it('给了补几格就照着补（屏高变了格子不增减）', () => {
    const plan = planPhoneFeed(0, 0, [6, 5, 7]);
    expect(plan.map((column) => column.fills.length)).toEqual([6, 5, 7]);
  });

  it('句号：从屏幕上面落下（不矮于 844，比 844 高按屏高），弹起高度按句号大小换算', () => {
    expect(phonePeriodDrop(0, 844)).toEqual({
      fall: 844,
      bounce: (40 * 110) / 170,
    });
    expect(phonePeriodDrop(1, 664)).toEqual({
      fall: 844,
      bounce: (40 * 92) / 170,
    });
    expect(phonePeriodDrop(0, 932).fall).toBe(932);
  });
});
