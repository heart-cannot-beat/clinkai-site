import { describe, expect, it } from 'vitest';
import manifest from '../../design/assets/manifest.json';
import prototypeHtml from '../../design/motion/wall-renew-prototype/index.html?raw';
import renewScreen from '../../design/screens/02-wall-renew.html?raw';
import previewRound1 from '../../design/wall/preview.html?raw';
import previewRound2 from '../../design/wall/preview-round2.html?raw';
import previewRound3 from '../../design/wall/preview-round3.html?raw';
import designRounds from '../../design/wall/rounds.json';
import designWall from '../../design/wall/tiles.json';
import {
  buildRenewingWall,
  liftedStyle,
  renderLiveTiles,
  renderStillFrame,
  renewImageFiles,
  renewMotionData,
  stillBadgeStyle,
  stillFramePoses,
  type DesignRounds,
} from './renew';
import { designTiles } from './test-helpers';
import {
  plainImage,
  renderWallTiles,
  type DesignTile,
  type WallTile,
} from './wall';

// 版本墙「自己翻新」的三轮（W-01，#54）。基准是交接包：tiles.json（第 1 轮）、rounds.json（第 2、3 轮）、
// 静态帧 design/screens/02-wall-renew.html、小样 design/motion/wall-renew-prototype/。
// 设计侧重新导出后这里的测试会挂，按 docs/version-wall.md 同步。

const rounds: DesignRounds = designRounds;
const designImage = plainImage((file) => `../assets/img/${file}`);
const wall = buildRenewingWall(designWall, rounds, designImage);

const assets = new Map(
  manifest.assets.map((asset) => [asset.file.replace(/^img\//, ''), asset]),
);

/** 一格里的图片文件名 */
const imagesIn = (html: string) =>
  [...html.matchAll(/<img src="\.\.\/assets\/img\/([^"]+)"/g)].map(
    (match) => match[1]!,
  );

/** 深拷贝一份 rounds.json，改坏一处，看核对能不能拦住 */
function broken(edit: (copy: DesignRounds) => void): DesignRounds {
  const copy = structuredClone(rounds);
  edit(copy);
  return copy;
}
const tilesOf = (copy: DesignRounds, round: number) =>
  copy.rounds[round]!.tiles as DesignTile[];

describe('三轮的数据', () => {
  it('三轮，每轮 40 格；第 1 轮就是 tiles.json', () => {
    expect(wall.rounds).toHaveLength(3);
    for (const tiles of wall.rounds) expect(tiles).toHaveLength(40);
    expect(wall.rounds[0]!.map((tile) => tile.html)).toEqual(
      designWall.tiles.map((tile) => tile.html),
    );
  });

  it('三轮按设计稿的写法画出来，和设计侧的三张预览页逐字一致', () => {
    const previews = [previewRound1, previewRound2, previewRound3];
    wall.rounds.forEach((tiles, round) => {
      expect(designTiles(previews[round]!), `第 ${round + 1} 轮`).toHaveLength(
        40,
      );
      expect(
        renderWallTiles({ tiles }).split('\n'),
        `第 ${round + 1} 轮`,
      ).toEqual(designTiles(previews[round]!));
    });
  });

  it('格子三轮都不变：位置、大小、比例和 tiles.json 一一对应', () => {
    for (const tiles of wall.rounds) {
      expect(
        tiles.map(({ index, left, top, width, height, ratio }) => [
          index,
          left,
          top,
          width,
          height,
          ratio,
        ]),
      ).toEqual(
        designWall.tiles.map(({ index, left, top, width, height, ratio }) => [
          index,
          left,
          top,
          width,
          height,
          ratio,
        ]),
      );
    }
  });

  it('每轮一张赢家，和 winner 对象说的是同一格；三张在不同的位置', () => {
    wall.rounds.forEach((tiles, round) => {
      expect(
        tiles.filter((tile) => tile.winner).map((tile) => tile.index),
      ).toEqual([wall.winners[round]!.index]);
    });
    expect(new Set(wall.winners.map((winner) => winner.index)).size).toBe(3);
    // 第 1 轮的赢家是右下那张钴蓝横幅「Mute the city.」
    expect(wall.winners[0]!.index).toBe(34);
  });

  it('上一轮的赢家在下一轮里留在原位，内容不变', () => {
    for (const round of [1, 2]) {
      const previous = wall.winners[round - 1]!.index;
      const tiles = wall.rounds[round]!;
      expect(
        tiles.filter((tile) => tile.carriedOver).map((tile) => tile.index),
      ).toEqual([previous]);
      // 除了「是不是赢家」「是不是留下来的」这两个记号，别的都一样
      const content = (tile: WallTile) =>
        Object.fromEntries(
          Object.entries(tile).filter(
            ([key]) => key !== 'carriedOver' && key !== 'winner',
          ),
        );
      expect(content(tiles[previous]!)).toEqual(
        content(wall.rounds[round - 1]![previous]!),
      );
    }
  });

  it('同一轮里没有哪张照片出现两次', () => {
    wall.rounds.forEach((tiles, round) => {
      const photos = tiles
        .flatMap((tile) => imagesIn(tile.html))
        .filter((file) => assets.get(file)?.kind === 'ad-image');

      expect(photos.length, `第 ${round + 1} 轮`).toBeGreaterThan(15);
      expect(new Set(photos).size, `第 ${round + 1} 轮`).toBe(photos.length);
    });
  });

  it('第 2、3 轮各有 22 张自己的图（上一轮的赢家留下来的那张不算）', () => {
    for (const round of [1, 2]) {
      const own = wall.rounds[round]!.filter((tile) => !tile.carriedOver)
        .flatMap((tile) => imagesIn(tile.html))
        .filter((file) => file.startsWith(`pebble_r${round + 1}`));
      expect(new Set(own).size).toBe(22);
    }
  });

  it('三轮一共 70 张图，正好是图片清单里标着用在 02-wall-renew 的那些', () => {
    const files = renewImageFiles(designWall, rounds);
    const listed = manifest.assets
      .filter((asset) => asset.usedIn.includes('02-wall-renew'))
      .map((asset) => asset.file.replace(/^img\//, ''))
      .sort();

    expect(files).toHaveLength(70);
    expect(files).toEqual(listed);
  });

  it('墙里只有广告图片和产品图，没有达人素材（CLAUDE.md 规则 4）', () => {
    for (const file of renewImageFiles(designWall, rounds)) {
      expect(['ad-image', 'product-cutout'], file).toContain(
        assets.get(file)?.kind,
      );
    }
  });

  it('七张带人的图按像素摆、放大裁掉了桌上的耳机盒，不是铺满（design/wall/README.md「三轮」）', () => {
    const placed = wall.rounds.flatMap((tiles) =>
      tiles.flatMap((tile) =>
        [
          ...tile.html.matchAll(
            /<img src="\.\.\/assets\/img\/([^"]+\.jpg)" alt="" style="([^"]*)">/g,
          ),
        ]
          .filter(([, , style]) => !style!.includes('object-fit: cover'))
          .map(([, file]) => file!),
      ),
    );
    const noted = manifest.assets
      .filter((asset) => asset.note?.includes('墙里已经放大裁掉'))
      .map((asset) => asset.file.replace(/^img\//, ''));

    expect(new Set(placed).size).toBe(7);
    expect([...new Set(placed)].sort()).toEqual(noted.sort());
  });

  it('动效要读的数原样取自 rounds.json', () => {
    expect(renewMotionData(wall)).toEqual({
      winners: rounds.rounds.map((round) => round.winner),
      timing: rounds.timingMs,
    });
  });
});

describe('三轮的数据：对不上就在构建时报错', () => {
  const build = (copy: DesignRounds) =>
    buildRenewingWall(designWall, copy, designImage);

  it('不是三轮', () => {
    expect(() => build(broken((copy) => copy.rounds.pop()))).toThrow('三轮');
  });

  it('格子挪了位置', () => {
    expect(() =>
      build(broken((copy) => (tilesOf(copy, 1)[5]!.left += 1))),
    ).toThrow('第 2 轮第 5 格的 left');
  });

  it('赢家对不上', () => {
    expect(() =>
      build(broken((copy) => (copy.rounds[2]!.winner.index = 3))),
    ).toThrow('第 3 轮的赢家对不上');
  });

  it('留下来的那张不是上一轮的赢家，或者内容变了', () => {
    expect(() =>
      build(
        broken((copy) => {
          tilesOf(copy, 1)[34]!.carriedOver = false;
          tilesOf(copy, 1)[3]!.carriedOver = true;
        }),
      ),
    ).toThrow('上一轮的赢家');
    expect(() =>
      build(broken((copy) => (tilesOf(copy, 2)[0]!.background = '#000000'))),
    ).toThrow('第 3 轮第 0 格是上一轮的赢家，background');
  });
});

describe('静态帧：和 design/screens/02-wall-renew.html 一字不差', () => {
  // 设计稿里墙那一块：role="img" 那个 div 里、「胜出」标签之前的四行
  const designLines = (() => {
    const lines = renewScreen.split('\n');
    const start = lines.findIndex((line) => line.startsWith('<div role="img"'));
    const badge = lines.findIndex(
      (line, index) => index > start && line.startsWith('<span'),
    );
    return lines.slice(start + 1, badge);
  })();

  it('设计稿里有这四行（防止读错位置导致空比空）', () => {
    expect(designLines).toHaveLength(4);
    expect(designLines[0]).toMatch(
      /^<div style="position: absolute; inset: 0; filter: grayscale\(0\.7\) brightness\(0\.5\)">/,
    );
  });

  it('按 rounds.json 的 stillFrame 和小样 still() 的公式从数据算出来，和设计稿逐字一致', () => {
    expect(renderStillFrame(wall).split('\n')).toEqual(designLines);
  });

  it('远的 18 格还是第 1 轮，中间一圈 4 格在翻，近的 17 格已经是第 2 轮，赢家抬着', () => {
    const poses = stillFramePoses(
      wall.rounds[0]!,
      wall.winners[0]!.index,
      wall.stillFrame,
    );
    const count = (kind: string) =>
      poses.filter((pose) => pose.kind === kind).length;

    expect([
      count('far'),
      count('turning'),
      count('near'),
      count('winner'),
    ]).toEqual([18, 4, 17, 1]);
  });

  it('赢家抬着的样子就是 rounds.json 第 1 轮的 winner', () => {
    expect(liftedStyle(wall.winners[0]!)).toBe(
      'transform-origin: 100% 50%; transform: translate(-64px,-10px) scale(1.2); box-shadow: 0 30px 70px rgba(0,0,0,0.6); z-index: 3; ',
    );
  });

  it('「胜出」的位置照 rounds.json：标签的右上角在 (1402, 530)，按右边定位，和设计稿写的一样', () => {
    const winner = wall.winners[0]!;

    expect([winner.badge.right, winner.badge.top]).toEqual([1402, 530]);
    expect(stillBadgeStyle(winner)).toBe('right: 38px; top: 530px');
    expect(renewScreen).toContain(
      `<span style="position: absolute; ${stillBadgeStyle(winner)}; z-index: 4;`,
    );
  });

  it('三轮的「胜出」是同一条规则：右上角在赢家抬起后的外框右上角往里 12px', () => {
    for (const { liftedBox, badge } of wall.winners) {
      expect([badge.right, badge.top]).toEqual([
        liftedBox.left + liftedBox.width - 12,
        liftedBox.top + 12,
      ]);
    }
  });
});

describe('动效版：每格三面，和小样一字不差', () => {
  const html = renderLiveTiles(
    buildRenewingWall(
      designWall,
      rounds,
      plainImage((file) => `../../assets/img/${file}`),
    ),
  );
  const siteTiles = html.split('\n');
  // 小样里的一格：<div class="t" ...> 里面三面 <div class="f">，最后一层 <i class="sh">
  const prototypeTiles = prototypeHtml
    .split('\n')
    .filter((line) => line.startsWith('<div class="t'));
  // 一面：藏没藏、样式、里面的内容（两边开标签里属性的顺序不一样，拆开比）
  const faces = (line: string) =>
    line
      .split(/(?=<div (?:class="f"|data-face="\d"))/)
      .slice(1)
      .map((face) => {
        const body = face.replace(
          /<i (?:class="sh"|data-shade)><\/i><\/div>$/,
          '',
        );
        const open = body.slice(0, body.indexOf('>') + 1);
        return {
          hidden: / hidden[ >]/.test(open),
          style: /style="([^"]*)"/.exec(open)?.[1],
          html: body.slice(open.length),
        };
      });

  it('40 格，每格三面', () => {
    expect(siteTiles).toHaveLength(40);
    expect(prototypeTiles).toHaveLength(40);
    for (const line of siteTiles) expect(faces(line)).toHaveLength(3);
  });

  it('每一面（底色、字色、里面的内容）和小样一样，第 2、3 轮的两面先藏着', () => {
    siteTiles.forEach((line, index) => {
      expect(faces(line), `第 ${index} 格`).toEqual(
        faces(prototypeTiles[index]!),
      );
    });
  });

  it('外框只有位置，带着比例、语言和母版的记号；每格一层压暗的薄片', () => {
    siteTiles.forEach((line, index) => {
      const tile = designWall.tiles[index]!;
      expect(line).toMatch(
        new RegExp(
          `^<div data-tile data-ratio="${tile.ratio}"${tile.language ? ` data-language="${tile.language}"` : ''}${tile.keyVisual ? ' data-key-visual' : ''} style="left: ${tile.left}px; top: ${tile.top}px; width: ${tile.width}px; height: ${tile.height}px">`,
        ),
      );
      expect(line).toMatch(/<i data-shade><\/i><\/div>$/);
    });
  });
});
