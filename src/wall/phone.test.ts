import { describe, expect, it } from 'vitest';
import manifest from '../../design/assets/manifest.json';
import shortScreen from '../../design/screens-mobile/02-wall-renew-664.html?raw';
import phoneScreen from '../../design/screens-mobile/02-wall-renew.html?raw';
import designMobile from '../../design/wall/mobile.json';
import designRounds from '../../design/wall/rounds.json';
import designWall from '../../design/wall/tiles.json';
import {
  buildPhoneRounds,
  buildPhoneWall,
  phoneBadgePosition,
  phoneRenewMotionData,
  phoneStillPoses,
  renderPhoneLiveTiles,
  renderPhoneStill,
  type DesignPhoneWall,
} from './phone';
import {
  phoneLiveBadgePoint,
  phoneWallPoint,
  phoneWallShortAt,
} from './phone-short';
import { buildRenewingWall, type DesignRounds } from './renew';
import { plainImage, type DesignTile } from './wall';

// 手机上的版本墙（P-02）。基准是交接包：design/wall/mobile.json（27 格的排法、赢家、静态帧的界线）
// 和 design/screens-mobile/02-wall-renew.html（静态帧那一帧）。图画成设计稿里的 <img>，逐格比 HTML。

const rounds: DesignRounds = designRounds;
const mobile = designMobile as DesignPhoneWall;
const designImage = plainImage((file) => `../assets/img/${file}`);
const desktop = buildRenewingWall(designWall, rounds, designImage);
const wall = buildPhoneWall(mobile, desktop);
const designTiles: DesignTile[][] = [
  designWall.tiles,
  ...rounds.rounds.slice(1).map((round) => round.tiles as DesignTile[]),
];
const phoneRounds = buildPhoneRounds(wall, designTiles, () => designImage);

const assets = new Map(
  manifest.assets.map((asset) => [asset.file.replace(/^img\//, ''), asset]),
);

/** 一段 HTML 里的图片文件名 */
const imagesIn = (html: string) =>
  [...html.matchAll(/<img src="\.\.\/assets\/img\/([^"]+)"/g)].map(
    (match) => match[1]!,
  );

/**
 * 那一帧里墙上的小图：role="img" 那一块里一行一格。
 * 那一帧把 mobile.json 里的 308.0、220.0 原样写成了 308.0px、220.0px，数值一样，比之前写成 308px
 */
function frameTiles(screen = phoneScreen): string[] {
  const start = screen.indexOf('<div role="img"');
  const end = screen.indexOf('<span style="position: absolute; right:', start);
  return (
    screen
      .slice(start, end)
      .split('\n')
      // 664 那一帧外面多一层缩放（transform-origin: 195px 0），不是格子
      .filter(
        (line) =>
          line.startsWith('<div style="') &&
          !line.includes('transform-origin: 195px 0'),
      )
      .map((line) => line.replace(/(\d)\.0px/g, '$1px'))
  );
}

function broken(edit: (copy: DesignPhoneWall) => void): DesignPhoneWall {
  const copy = structuredClone(mobile);
  edit(copy);
  return copy;
}

describe('手机上的墙：读的是 design/wall/mobile.json', () => {
  it('27 格，格号不重；和没用到的 13 格合起来正好是桌面的 40 格', () => {
    expect(wall.tiles).toHaveLength(27);
    expect(new Set(wall.tiles.map((tile) => tile.index)).size).toBe(27);
    expect(mobile.unusedSlots).toHaveLength(13);
  });

  it('三轮的赢家（34、0、24）都在里面，和 rounds.json 一样', () => {
    expect(wall.winners).toEqual([34, 0, 24]);
    expect(wall.winners).toEqual(desktop.winners.map((winner) => winner.index));
    for (const winner of wall.winners) {
      expect(wall.tiles.map((tile) => tile.index)).toContain(winner);
    }
  });

  it('每格只是等比缩小：比例和桌面那一格一样，倍数 = 手机上的宽 ÷ 桌面上的宽', () => {
    for (const tile of wall.tiles) {
      const desktopTile = desktop.rounds[0]![tile.index]!;
      expect(tile.scale).toBeCloseTo(tile.width / desktopTile.width, 10);
      expect(tile.height / tile.width).toBeCloseTo(
        desktopTile.height / desktopTile.width,
        2,
      );
    }
  });

  it('每格的图和桌面同一格同一轮的一样（三轮都是）', () => {
    for (const [round, tiles] of phoneRounds.entries()) {
      for (const slot of wall.tiles) {
        expect(
          imagesIn(tiles[slot.index]!.html),
          `第 ${round + 1} 轮第 ${slot.index} 格`,
        ).toEqual(imagesIn(desktop.rounds[round]![slot.index]!.html));
        expect(tiles[slot.index]!.background).toBe(
          desktop.rounds[round]![slot.index]!.background,
        );
      }
    }
  });

  it('墙里没有达人素材（CLAUDE.md 规则 4）：只有广告图片和产品图', () => {
    const files = phoneRounds.flatMap((tiles) =>
      wall.tiles.flatMap((slot) => imagesIn(tiles[slot.index]!.html)),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(['ad-image', 'product-cutout'], file).toContain(
        assets.get(file)?.kind,
      );
    }
  });

  it('核对能拦住改坏的 mobile.json', () => {
    expect(() =>
      buildPhoneWall(
        broken((copy) => {
          copy.winners['2'] = 15;
        }),
        desktop,
      ),
    ).toThrow(/第 2 轮的赢家/);
    expect(() =>
      buildPhoneWall(
        broken((copy) => {
          copy.slots[1]!.index = copy.slots[0]!.index;
        }),
        desktop,
      ),
    ).toThrow(/重复/);
    expect(() =>
      buildPhoneWall(
        broken((copy) => {
          copy.slots[0]!.height *= 1.2;
        }),
        desktop,
      ),
    ).toThrow(/比例/);
    expect(() =>
      buildPhoneWall(
        broken((copy) => {
          copy.unusedSlots.pop();
        }),
        desktop,
      ),
    ).toThrow(/没用到的格子/);
  });
});

describe('手机静态帧：和 design/screens-mobile/02-wall-renew.html 那一帧一样', () => {
  it('27 格，一格一格的 HTML 一字不差（顺序照 mobile.json，抬着的赢家在最后）', () => {
    const ours = renderPhoneStill(wall, phoneRounds).split('\n');
    const theirs = frameTiles();

    expect(theirs).toHaveLength(27);
    expect(ours).toEqual(theirs);
  });

  it('远近两条界线照 mobile.json（260、345）：已经翻成第 2 轮的 11 格、停在中途的 6 格、还是第 1 轮的 9 格', () => {
    const poses = phoneStillPoses(wall.tiles, 34, mobile.stillFrame);
    const count = (kind: string) =>
      poses.filter((pose) => pose.kind === kind).length;

    expect(mobile.stillFrame).toMatchObject({ near: 260, far: 345 });
    expect(count('winner')).toBe(1);
    expect(count('near')).toBe(11);
    expect(count('turning')).toBe(6);
    expect(count('far')).toBe(9);
  });

  it('「胜出」在抬起来以后那一格的右上角里面，离右、上各 10px（那一帧里是 right 82、top 436）', () => {
    expect(phoneBadgePosition(wall, 1)).toEqual({ right: 82, top: 436 });
    expect(phoneScreen).toContain('right: 82px; top: 436px');
    expect(wall.badgeOnLight).toEqual([false, true, false]);
  });
});

describe('手机的动效版', () => {
  it('每格三面（三轮），第 2、3 轮的先藏着；外框是手机上的位置，带比例、语言、母版的记号', () => {
    const html = renderPhoneLiveTiles(wall, phoneRounds);
    const tiles = html.split('\n');

    expect(tiles).toHaveLength(27);
    for (const [position, tile] of tiles.entries()) {
      const slot = wall.tiles[position]!;
      expect(tile).toContain(
        `style="left: ${slot.left}px; top: ${slot.top}px; width: ${slot.width}px; height: ${slot.height}px"`,
      );
      expect(tile.match(/data-face="/g)).toHaveLength(3);
      expect(tile.match(/ hidden>/g)).toHaveLength(2);
      expect(tile).toContain(' data-tile');
    }
    expect(html.match(/ data-key-visual/g)).toHaveLength(1);
  });

  it('三轮的赢家：手机这面墙里的第几格；原地放大 1.12 倍、不挪位置；标签的右上角在 390 − right', () => {
    const data = phoneRenewMotionData(wall, desktop.timing);

    expect(
      data.winners.map((winner) => wall.tiles[winner.index]!.index),
    ).toEqual([34, 0, 24]);
    for (const [round, winner] of data.winners.entries()) {
      expect(winner).toMatchObject({
        transformOrigin: '50% 50%',
        translate: [0, 0],
        scale: 1.12,
      });
      const badge = phoneBadgePosition(wall, round + 1);
      expect(winner.badge).toEqual({
        right: 390 - badge.right,
        top: badge.top,
        onLightBackground: [false, true, false][round],
      });
    }
    expect(data.timing).toEqual(desktop.timing);
  });
});

describe('矮屏（P-02b）：和 design/screens-mobile/02-wall-renew-664.html 那一帧一样', () => {
  it('那一帧里整面墙缩 0.88、往上挪 13.5，以 (195, 0) 为原点：和 mobile.json 的 short 一样', () => {
    expect(mobile.short).toMatchObject({
      height: 664,
      scale: 0.88,
      translateY: -13.5,
      transformOrigin: [195, 0],
    });
    expect(shortScreen).toContain(
      'transform-origin: 195px 0; transform: translateY(-13.5px) scale(0.88)',
    );
  });

  it('那一帧里的 27 格和 844 那一帧一格一格一样，只是外面多了缩的那一层', () => {
    expect(frameTiles(shortScreen)).toHaveLength(27);
    expect(frameTiles(shortScreen)).toEqual(frameTiles());
  });

  it('「胜出」不跟着缩：跟着抬起来那一格缩完以后的右上角，离右、上各 10（那一帧里是 right 97、top 372）', () => {
    expect(phoneBadgePosition(wall, 1, 1)).toEqual({ right: 97, top: 372 });
    expect(shortScreen).toContain('right: 97px; top: 372px');
  });

  it('664 到 844 之间整面墙的倍数和上挪的距离按比例过渡；844 那一帧不缩', () => {
    expect(phoneWallShortAt(wall.short, 0)).toEqual({
      scale: 1,
      translateY: 0,
    });
    expect(phoneWallShortAt(wall.short, 1)).toEqual({
      scale: 0.88,
      translateY: -13.5,
    });
    expect(phoneWallShortAt(wall.short, 0.5).scale).toBeCloseTo(0.94, 10);
    expect(phoneWallPoint(wall.short, 1, 195, 0)).toEqual({ x: 195, y: -13.5 });
  });

  it('动效版的「胜出」：844 那一帧的那一点照整面墙缩完挪，离右、上照旧 10；u = 1 时和静态帧的取整前一样', () => {
    const data = phoneRenewMotionData(wall, desktop.timing);
    const point = data.winners[0]!.badge;
    expect(data.phone).toEqual({
      short: wall.short,
      badgeInset: { right: 10, top: 10 },
    });
    expect(phoneLiveBadgePoint(wall.short, wall.badgeInset, 0, point)).toBe(
      point,
    );
    const moved = phoneLiveBadgePoint(wall.short, wall.badgeInset, 1, point);
    expect(Math.abs(390 - moved.right - 97)).toBeLessThan(1);
    expect(Math.abs(moved.top - 372)).toBeLessThan(1);
  });

  it('三轮赢家的「胜出」在 664 到 844 之间都不压在页头胶囊（离顶 14、高 44）底下：第 2 轮的赢家在最上面', () => {
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      for (const round of [1, 2, 3]) {
        expect(phoneBadgePosition(wall, round, u).top).toBeGreaterThanOrEqual(
          58,
        );
      }
    }
    const tops = [1, 2, 3].map(
      (round) => phoneBadgePosition(wall, round, 1).top,
    );
    expect(Math.min(...tops)).toBe(tops[1]);
  });
});
