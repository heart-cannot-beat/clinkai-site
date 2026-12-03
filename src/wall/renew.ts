// 版本墙「自己翻新」的三轮（W-01，#54）：design/motion.md「02 版本墙：自己翻新」，
// 数据在 design/wall/README.md「三轮」。第 1 轮是 tiles.json，第 2、3 轮是 rounds.json：
// 同样的 40 格，每格翻过来以后放什么；另有每轮的赢家、它抬起来的位置、各段的时长、静态帧的规则。
//
// 这里和 wall.ts 一样只在构建时跑：读数据、核对、把图换成站点自己的画法、输出两份静态 HTML——
// 静态帧（退路，design/screens/02-wall-renew.html 那一帧）和动效版的墙（每格三面，同一时刻只显示一面）。
// 动起来以后每一帧什么样在 src/home/wall-renew-motion.ts。

import type { PhoneWallShort } from './phone-short';
import {
  buildWall,
  tileData,
  tileHtml,
  wallImageFiles,
  type DesignTile,
  type DesignWall,
  type WallImageRenderer,
  type WallTile,
} from './wall';

/** 一轮的赢家怎么抬：数都在 rounds.json 每轮的 winner 里，代码里不另写一份 */
export interface RoundWinner {
  /** 在 40 格里是第几格 */
  index: number;
  /** 抬起来时的变换原点。三张各不相同，为的是抬起来以后不出屏幕、不盖住计数块 */
  transformOrigin: string;
  /** 抬起来时的位移（像素）：[x, y] */
  translate: readonly number[];
  scale: number;
  /** 抬起后的外框（画布像素），只用来核对 */
  liftedBox: { left: number; top: number; width: number; height: number };
  /** 「胜出」标签：right、top 是它右上角在画布上的位置；浅色底的赢家用墨色底的标签 */
  badge: { right: number; top: number; onLightBackground: boolean };
}

/** 各段多少毫秒（rounds.json 的 timingMs），名字照抄 */
export interface RenewTiming {
  entranceDelay: number;
  entranceFlight: number;
  holdBeforeFirstPick: number;
  holdBeforePick: number;
  dimOthers: number;
  liftWinner: number;
  badgeDelay: number;
  badgeIn: number;
  lookAtWinner: number;
  counterTick: number;
  waveSpread: number;
  waveJitter: number;
  turn: number;
  afterWave: number;
  dropWinner: number;
  afterDrop: number;
}

/** rounds.json 里这里用到的部分 */
export interface DesignRounds {
  rounds: {
    round: number;
    /** 第 1 轮写的是 "tiles.json"：第 1 轮的数据就是 tiles.json */
    tiles: string | DesignTile[];
    winner: RoundWinner;
  }[];
  badge: { text: string };
  timingMs: RenewTiming;
  /** 静态帧：小图中心离赢家中心 near 以内的已经是第 2 轮，near 到 far 停在翻的中途，更远的还是第 1 轮 */
  stillFrame: { near: number; far: number };
}

export interface RenewingWall {
  /** 三轮，每轮 40 格，顺序和 tiles.json 一样。图已经换成站点自己的画法 */
  rounds: readonly (readonly WallTile[])[];
  winners: readonly RoundWinner[];
  timing: RenewTiming;
  stillFrame: { near: number; far: number };
  /** 「胜出」 */
  badgeText: string;
}

/** 每格的位置、大小、比例：三轮必须一一对应（格子不变，只换内容） */
const SLOT_FIELDS = [
  'index',
  'left',
  'top',
  'width',
  'height',
  'ratio',
] as const;
/** 上一轮的赢家留到下一轮：这些都不能变 */
const CONTENT_FIELDS = [
  'background',
  'color',
  'template',
  'language',
  'html',
] as const;

/** 三轮的小图，第 1 轮取自 tiles.json；核对格子、赢家、留下来的那一张 */
function designRounds(first: DesignWall, design: DesignRounds): DesignTile[][] {
  if (design.rounds.length !== 3) {
    throw new Error(
      `版本墙应该有三轮，rounds.json 里是 ${design.rounds.length} 轮`,
    );
  }
  const rounds = design.rounds.map((round, k) => {
    if (round.round !== k + 1) {
      throw new Error(`rounds.json 第 ${k + 1} 项写的是第 ${round.round} 轮`);
    }
    if (k === 0) {
      if (round.tiles !== 'tiles.json') {
        throw new Error('rounds.json 的第 1 轮应该写 "tiles.json"');
      }
      return first.tiles;
    }
    if (!Array.isArray(round.tiles)) {
      throw new Error(`rounds.json 第 ${k + 1} 轮没有小图`);
    }
    return round.tiles;
  });

  rounds.forEach((tiles, k) => {
    const label = `第 ${k + 1} 轮`;
    if (tiles.length !== first.tiles.length) {
      throw new Error(
        `${label}有 ${tiles.length} 格，第 1 轮是 ${first.tiles.length} 格`,
      );
    }
    tiles.forEach((tile, index) => {
      for (const field of SLOT_FIELDS) {
        if (tile[field] !== first.tiles[index]![field]) {
          throw new Error(
            `${label}第 ${index} 格的 ${field} 和 tiles.json 不一样：格子三轮都不变`,
          );
        }
      }
    });

    const winner = design.rounds[k]!.winner;
    const flagged = tiles
      .filter((tile) => tile.winner)
      .map((tile) => tile.index);
    if (flagged.length !== 1 || flagged[0] !== winner.index) {
      throw new Error(
        `${label}的赢家对不上：小图里标着 ${flagged.join('、') || '没有'}，winner 写的是 ${winner.index}`,
      );
    }
    if (winner.translate.length !== 2) {
      throw new Error(`${label}赢家的 translate 应该是 [x, y]`);
    }

    if (k === 0) return;
    const previous = design.rounds[k - 1]!.winner.index;
    const carried = tiles
      .filter((tile) => tile.carriedOver)
      .map((tile) => tile.index);
    if (carried.length !== 1 || carried[0] !== previous) {
      throw new Error(
        `${label}留在原位的应该是上一轮的赢家（第 ${previous} 格），标着的是 ${carried.join('、') || '没有'}`,
      );
    }
    for (const field of CONTENT_FIELDS) {
      if (tiles[previous]![field] !== rounds[k - 1]![previous]![field]) {
        throw new Error(
          `${label}第 ${previous} 格是上一轮的赢家，${field} 应该和上一轮一样`,
        );
      }
    }
  });
  return rounds;
}

/** 三轮用到的所有图片文件名，去重、排好序 */
export function renewImageFiles(
  first: DesignWall,
  design: DesignRounds,
): string[] {
  const files = designRounds(first, design).flatMap((tiles) =>
    wallImageFiles({ tiles }),
  );
  return [...new Set(files)].sort();
}

/** 把三轮的定稿数据变成站点上的墙。renderImage 和 buildWall 一样：把小图里的每张图画成 HTML */
export function buildRenewingWall(
  first: DesignWall,
  design: DesignRounds,
  renderImage: WallImageRenderer,
): RenewingWall {
  const rounds = designRounds(first, design).map(
    (tiles) => buildWall({ tiles }, renderImage).tiles,
  );
  return {
    rounds,
    winners: design.rounds.map((round) => round.winner),
    timing: design.timingMs,
    stillFrame: design.stillFrame,
    badgeText: design.badge.text,
  };
}

// ---------- 静态帧 ----------

/** 静态帧里一格的样子 */
export type StillPose =
  /** 第 1 轮的赢家，抬着 */
  | { kind: 'winner' }
  /** 已经翻成第 2 轮 */
  | { kind: 'near' }
  /** 停在翻的中途：face 是正对着的那一面（0 是第 1 轮，1 是第 2 轮），style 写在位置前面 */
  | { kind: 'turning'; face: 0 | 1; style: string }
  /** 还是第 1 轮，暗着 */
  | { kind: 'far' };

const center = (tile: {
  left: number;
  top: number;
  width: number;
  height: number;
}) => [tile.left + tile.width / 2, tile.top + tile.height / 2] as const;

/**
 * 静态帧里每一格是什么样子：rounds.json 的 stillFrame 定了远近两条界线，
 * 中途那一圈转多少度、多暗，照小样 design/motion/wall-renew-prototype/ 的 still()：
 * 前一半（u < 0.5）已经换成第 2 轮的画面，转 −18 到 −73 度，亮度 1 到 0.75；
 * 后一半还是第 1 轮，转 0 到 75 度，去色、亮度 0.62 到 0.52。
 */
export function stillFramePoses(
  tiles: readonly WallTile[],
  winner: number,
  { near, far }: { near: number; far: number },
): StillPose[] {
  const [wx, wy] = center(tiles[winner]!);
  return tiles.map((tile, index): StillPose => {
    if (index === winner) return { kind: 'winner' };
    const [x, y] = center(tile);
    const distance = Math.hypot(x - wx, y - wy);
    if (distance < near) return { kind: 'near' };
    if (distance >= far) return { kind: 'far' };
    const u = (distance - near) / (far - near);
    if (u < 0.5) {
      return {
        kind: 'turning',
        face: 1,
        style: `transform: perspective(900px) rotateY(${Math.round(-18 - 110 * u)}deg); filter: brightness(${(1 - 0.5 * u).toFixed(2)}); `,
      };
    }
    return {
      kind: 'turning',
      face: 0,
      style: `transform: perspective(900px) rotateY(${Math.round((u - 0.5) * 150)}deg); filter: grayscale(0.7) brightness(${(0.62 - 0.2 * (u - 0.5)).toFixed(2)}); `,
    };
  });
}

/** 第 1 轮的赢家抬着的样子，写在它位置前面（和小样 pick() 抬到头时一样） */
export function liftedStyle(winner: RoundWinner): string {
  const [x, y] = winner.translate;
  return `transform-origin: ${winner.transformOrigin}; transform: translate(${x}px,${y}px) scale(${winner.scale}); box-shadow: 0 30px 70px rgba(0,0,0,0.6); z-index: 3; `;
}

/**
 * 静态帧的小图，四行，和 design/screens/02-wall-renew.html 一样：
 * 暗着的第 1 轮（整组去色变暗）、翻到一半的、已经翻成第 2 轮的、抬着的赢家。每一行里按格子的顺序。
 */
export function renderStillFrame(wall: RenewingWall): string {
  const winner = wall.winners[0]!;
  const poses = stillFramePoses(wall.rounds[0]!, winner.index, wall.stillFrame);
  const [first, second] = [wall.rounds[0]!, wall.rounds[1]!];
  const far: string[] = [];
  const turning: string[] = [];
  const near: string[] = [];
  let lifted = '';
  poses.forEach((pose, index) => {
    if (pose.kind === 'far') far.push(tileHtml(first[index]!));
    if (pose.kind === 'near') near.push(tileHtml(second[index]!));
    if (pose.kind === 'turning') {
      const tile = (pose.face === 0 ? first : second)[index]!;
      turning.push(tileHtml(tile, { stylePrefix: pose.style }));
    }
    if (pose.kind === 'winner') {
      lifted = tileHtml(first[index]!, { stylePrefix: liftedStyle(winner) });
    }
  });
  return [
    `<div style="position: absolute; inset: 0; filter: grayscale(0.7) brightness(0.5)">${far.join('')}</div>`,
    turning.join(''),
    near.join(''),
    lifted,
  ].join('\n');
}

/**
 * 静态稿里「胜出」标签的左边：design/screens/02-wall-renew.html 写的是 left: 1322px，
 * 是 rounds.json 的 right（1402）减 80。标签实际只有约 69 宽，所以静态帧里它的右上角比
 * rounds.json 写的偏左约 11px；动效版照 rounds.json 摆（右上角对齐）。两边对不上，已在 #54 报给设计侧。
 */
export const STILL_BADGE_OFFSET = 80;

// ---------- 动效版 ----------

/**
 * 动效要读的数：每轮的赢家、各段时长，原样取自 rounds.json。
 * 记在动效版那面墙的 data-renew 上（JSON），浏览器里的场景模块从页面上读，
 * 不把整份 rounds.json（每格的 HTML）打进脚本。
 */
export interface RenewMotionData {
  winners: readonly RoundWinner[];
  timing: RenewTiming;
  /**
   * 只有手机那面墙有（P-02b）：矮屏上整面墙怎么缩、「胜出」离那一格右上角多远，
   * 场景模块按屏高挪动效版的标签（phone-short.ts 的 phoneLiveBadgePoint）
   */
  phone?: {
    short: PhoneWallShort;
    badgeInset: { right: number; top: number };
  };
}

export function renewMotionData(wall: RenewingWall): RenewMotionData {
  return { winners: wall.winners, timing: wall.timing };
}

/**
 * 动效版的墙：每格一个外框（只有位置），里面三面（三轮各一面，第 2、3 轮的先藏着）和一层翻的时候压暗用的薄片。
 * 每一面的写法和小样里的 .f 一样：自己的底色、字色，裁在格子里。
 * 外框带着 data-tile 和比例、语言、母版的记号（进场要读，和第 2 屏的 annotated 一样）。
 */
export function renderLiveTiles(wall: RenewingWall): string {
  const first = wall.rounds[0]!;
  return first
    .map((tile, index) => {
      const faces = wall.rounds
        .map((round, face) => {
          const shown = round[index]!;
          // hidden 写在最后：场景模块来回切换它时属性的顺序不变，退回静态帧时 HTML 一字不差
          return `<div data-face="${face}" style="position: absolute; left: 0; top: 0; width: ${shown.width}px; height: ${shown.height}px; overflow: hidden; background: ${shown.background}; color: ${shown.color}"${face === 0 ? '' : ' hidden'}>${shown.html}</div>`;
        })
        .join('');
      return `<div${tileData(tile)} style="left: ${tile.left}px; top: ${tile.top}px; width: ${tile.width}px; height: ${tile.height}px">${faces}<i data-shade></i></div>`;
    })
    .join('\n');
}
