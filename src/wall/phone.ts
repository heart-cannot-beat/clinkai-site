// 手机上的版本墙（P-02）：design/wall/mobile.json，静态帧是 design/screens-mobile/02-wall-renew.html。
// 沿用桌面 40 格里的 27 格：index 和 tiles.json、rounds.json 一一对应，每格的比例、底色、字、图片的裁法都不变，
// 只是换了位置、整格等比缩小（倍数 = 手机上的宽 ÷ tiles.json 里的宽，格子里的内容整体按这个倍数缩）。
// 所以三轮每格放什么，照旧读桌面那三轮（renew.ts 的 RenewingWall）。坐标是 390×844 画面上的像素。
//
// 和 renew.ts 一样只在构建时跑：核对、输出静态 HTML。
import { phoneWallPoint, type PhoneWallShort } from './phone-short';
import type {
  RenewingWall,
  RenewMotionData,
  RenewTiming,
  RoundWinner,
} from './renew';
import {
  buildWall,
  tileData,
  type DesignTile,
  type WallImageRenderer,
  type WallTile,
} from './wall';

/** mobile.json 里的一格：桌面第 index 格放到手机画面上的位置和大小 */
export interface PhoneSlot {
  index: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** mobile.json 里这里用到的部分 */
export interface DesignPhoneWall {
  canvas: { width: number; height: number };
  slots: PhoneSlot[];
  unusedSlots: number[];
  /** 三轮的赢家各是第几格（键是轮数） */
  winners: Record<string, number>;
  /** 赢家抬起来：原地放大，不挪位置 */
  lift: { transformOrigin: string; translate: number[]; scale: number };
  /** 「胜出」标签：抬起来以后那一格的右上角里面，离右、上各几 px；哪一轮是浅色底（墨色底的标签） */
  badge: {
    text: string;
    inset: { right: number; top: number };
    onLightBackground: Record<string, boolean>;
  };
  counter: { left: number; top: number; width: number; height: number };
  /** 静态帧：格子中心离第 1 轮赢家中心 near 以内的已经是第 2 轮，near 到 far 停在翻的中途 */
  stillFrame: { near: number; far: number };
  /** 矮屏（P-02b，12-03 加）：屏高 664 时整面墙缩到 scale、往上挪 translateY，以 transformOrigin 为原点 */
  short: {
    height: number;
    scale: number;
    translateY: number;
    transformOrigin: number[];
  };
}

/** 手机上的一格：位置，和桌面那一格放大缩小多少倍 */
export interface PhoneTile extends PhoneSlot {
  /** 手机上的宽 ÷ 桌面上的宽 */
  scale: number;
}

export interface PhoneWall {
  /** 27 格，按 mobile.json 的顺序 */
  tiles: readonly PhoneTile[];
  /** 三轮的赢家各是第几格（桌面的格号） */
  winners: readonly number[];
  liftScale: number;
  badgeText: string;
  badgeInset: { right: number; top: number };
  /** 三轮各自的赢家是不是浅色底 */
  badgeOnLight: readonly boolean[];
  stillFrame: { near: number; far: number };
  /** 画面多宽多高（390×844） */
  canvas: { width: number; height: number };
  /** 矮屏上整面墙怎么缩（phone-short.ts） */
  short: PhoneWallShort;
}

/** 比例允许差多少：mobile.json 的宽高写到两位小数 */
const RATIO_TOLERANCE = 0.01;

/**
 * 核对 mobile.json：27 格、格号不重、没用到的正好是剩下的；三轮的赢家和 rounds.json 一样、都在里面；
 * 每格的比例和桌面那一格一样（只缩放，不改裁法）。
 */
export function buildPhoneWall(
  design: DesignPhoneWall,
  desktop: Pick<RenewingWall, 'rounds' | 'winners'>,
): PhoneWall {
  const first = desktop.rounds[0]!;
  const used = design.slots.map((slot) => slot.index);
  if (new Set(used).size !== used.length) {
    throw new Error('手机上的版本墙有重复的格子');
  }
  const all = [...used, ...design.unusedSlots].sort((a, b) => a - b);
  if (
    all.length !== first.length ||
    all.some((index, position) => index !== position)
  ) {
    throw new Error(
      `手机上用到的格子和没用到的格子合起来应该正好是桌面的 0 到 ${first.length - 1}`,
    );
  }
  const winners = [1, 2, 3].map((round) => {
    const index = design.winners[String(round)];
    const desktopWinner = desktop.winners[round - 1]!.index;
    if (index !== desktopWinner) {
      throw new Error(
        `手机上第 ${round} 轮的赢家写的是第 ${index} 格，rounds.json 里是第 ${desktopWinner} 格`,
      );
    }
    if (!used.includes(index)) {
      throw new Error(`第 ${round} 轮的赢家第 ${index} 格不在手机的墙上`);
    }
    return index;
  });
  const tiles = design.slots.map((slot): PhoneTile => {
    const tile = first[slot.index]!;
    const ratio = slot.width / slot.height;
    const desktopRatio = tile.width / tile.height;
    if (Math.abs(ratio / desktopRatio - 1) > RATIO_TOLERANCE) {
      throw new Error(
        `手机上第 ${slot.index} 格的比例（${slot.width}×${slot.height}）和桌面（${tile.width}×${tile.height}）不一样`,
      );
    }
    return { ...slot, scale: slot.width / tile.width };
  });
  return {
    tiles,
    winners,
    liftScale: design.lift.scale,
    badgeText: design.badge.text,
    badgeInset: design.badge.inset,
    badgeOnLight: [1, 2, 3].map(
      (round) => design.badge.onLightBackground[String(round)] ?? false,
    ),
    stillFrame: design.stillFrame,
    canvas: design.canvas,
    short: {
      scale: design.short.scale,
      translateY: design.short.translateY,
      origin: {
        x: design.short.transformOrigin[0] ?? 0,
        y: design.short.transformOrigin[1] ?? 0,
      },
    },
  };
}

/**
 * 手机上那面墙的三轮：按桌面的格号放，只有手机上用到的 27 格有东西。
 * designRounds 是三轮的设计稿小图（第 1 轮是 tiles.json）；renderImage(倍数) 把一格里的图画成 HTML
 * （站点上按缩完的大小挑尺寸，见 index.ts；和设计稿对照时画成原来的 <img>）
 */
export function buildPhoneRounds(
  wall: PhoneWall,
  designRounds: readonly (readonly DesignTile[])[],
  renderImage: (scale: number) => WallImageRenderer,
): WallTile[][] {
  return designRounds.map((tiles) => {
    const round: WallTile[] = [];
    for (const slot of wall.tiles) {
      round[slot.index] = buildWall(
        { tiles: [tiles[slot.index]!] },
        renderImage(slot.scale),
      ).tiles[0]!;
    }
    return round;
  });
}

const center = (tile: PhoneSlot) =>
  [tile.left + tile.width / 2, tile.top + tile.height / 2] as const;

/** 手机静态帧里一格的样子 */
export type PhoneStillPose =
  | { kind: 'winner' }
  | { kind: 'near' }
  | { kind: 'far' }
  /** 停在翻的中途：face 是正对着的那一面（0 是第 1 轮，1 是第 2 轮），angle 是转了几度 */
  | { kind: 'turning'; face: 0 | 1; angle: number };

/**
 * 手机静态帧里每一格是什么样子。远近两条界线照 mobile.json 的 stillFrame（离赢家中心 260、345）。
 * 中途那一圈的转法照 design/screens-mobile/02-wall-renew.html 那一帧：在两条界线之间从 0 度转到 180 度
 * （u = (距离 − near) ÷ (far − near)，转 180·u 度，四舍五入），转过 90 度以前看到的是第 2 轮那一面（往负的方向转），
 * 过了 90 度是第 1 轮那一面（还剩 180 − 180·u 度）。
 * 这和桌面静态帧的转法（renew.ts 的 stillFramePoses）不一样（mobile.json 的 stillFrame 写的是「和桌面同一个规则」）；
 * 设计侧在 #95 确认（12-03）这就是生成那一帧用的规则；透视 700px，motion.md「手机版」12-03 起写明了。
 */
export function phoneStillPoses(
  tiles: readonly PhoneSlot[],
  winner: number,
  { near, far }: { near: number; far: number },
): PhoneStillPose[] {
  const winnerTile = tiles.find((tile) => tile.index === winner);
  if (!winnerTile) throw new Error(`第 ${winner} 格不在手机的墙上`);
  const [wx, wy] = center(winnerTile);
  return tiles.map((tile): PhoneStillPose => {
    if (tile.index === winner) return { kind: 'winner' };
    const [x, y] = center(tile);
    const distance = Math.hypot(x - wx, y - wy);
    if (distance < near) return { kind: 'near' };
    if (distance >= far) return { kind: 'far' };
    const u = (distance - near) / (far - near);
    return u < 0.5
      ? { kind: 'turning', face: 1, angle: Math.round(-180 * u) }
      : { kind: 'turning', face: 0, angle: Math.round(180 * (1 - u)) };
  });
}

/** 静态帧里每种样子写在位置前面的样式（照那一帧） */
export function phoneStillStyle(
  pose: PhoneStillPose,
  liftScale: number,
): string {
  switch (pose.kind) {
    case 'far':
      return 'filter: grayscale(0.7) brightness(0.5); ';
    case 'near':
      return '';
    case 'turning':
      return pose.face === 1
        ? `transform: perspective(700px) rotateY(${pose.angle}deg); filter: brightness(0.86); `
        : `transform: perspective(700px) rotateY(${pose.angle}deg); filter: grayscale(0.7) brightness(0.57); `;
    case 'winner':
      return `transform-origin: 50% 50%; transform: scale(${liftScale}); box-shadow: 0 24px 56px rgba(0,0,0,0.6); z-index: 3; `;
  }
}

/** 手机上一格的 HTML：外框是手机上的位置和大小，里面是桌面那一格整体缩小 */
export function phoneTileHtml(
  slot: PhoneTile,
  tile: WallTile,
  { stylePrefix = '', attributes = '' } = {},
): string {
  return `<div${attributes} style="${stylePrefix}position: absolute; left: ${slot.left}px; top: ${slot.top}px; width: ${slot.width}px; height: ${slot.height}px; overflow: hidden; background: ${tile.background}; color: ${tile.color}"><div style="position: absolute; left: 0; top: 0; width: ${tile.width}px; height: ${tile.height}px; transform-origin: 0 0; transform: scale(${slot.scale.toFixed(4)})">${tile.html}</div></div>`;
}

/**
 * 手机静态帧的小图，按 mobile.json 的顺序，抬着的赢家放在最后（和那一帧一样）。
 * rounds 是手机上画好的三轮（图按手机上的大小挑尺寸，见 index.ts 的 phoneWall）
 */
export function renderPhoneStill(
  wall: PhoneWall,
  rounds: readonly (readonly WallTile[])[],
): string {
  const winner = wall.winners[0]!;
  const poses = phoneStillPoses(wall.tiles, winner, wall.stillFrame);
  const [first, second] = [rounds[0]!, rounds[1]!];
  const html: string[] = [];
  let lifted = '';
  wall.tiles.forEach((slot, position) => {
    const pose = poses[position]!;
    const stylePrefix = phoneStillStyle(pose, wall.liftScale);
    const face =
      pose.kind === 'near' || (pose.kind === 'turning' && pose.face === 1)
        ? second
        : first;
    const tile = phoneTileHtml(slot, face[slot.index]!, { stylePrefix });
    if (pose.kind === 'winner') lifted = tile;
    else html.push(tile);
  });
  return [...html, lifted].join('\n');
}

/**
 * 「胜出」标签的位置（right、top，相对 390×844 的画面）：抬起来以后那一格的右上角里面，离右、上各 10px，
 * 取整到像素（那一帧里是 right 82、top 436）。u 是矮屏上离 844 那一帧有多远（664 那一帧 u = 1，是 97、372）：
 * 整面墙缩了，标签不跟着缩，只跟着抬起来那一格的右上角走（motion.md「手机版 · 矮屏」）
 */
export function phoneBadgePosition(
  wall: PhoneWall,
  round: number,
  u = 0,
): { right: number; top: number } {
  const index = wall.winners[round - 1]!;
  const slot = wall.tiles.find((tile) => tile.index === index)!;
  const [x, y] = center(slot);
  const corner = phoneWallPoint(
    wall.short,
    u,
    x + (slot.width * wall.liftScale) / 2,
    y - (slot.height * wall.liftScale) / 2,
  );
  return {
    right: Math.round(wall.canvas.width - corner.x + wall.badgeInset.right),
    top: Math.round(corner.y + wall.badgeInset.top),
  };
}

// ---------- 动效版（design/motion.md「手机版 · 02 版本墙」） ----------

/**
 * 手机上动效版的墙：每格一个外框（只有位置，手机画面上的），里面三面（三轮各一面，第 2、3 轮的先藏着）
 * 和一层翻的时候压暗的薄片；每一面是桌面那一格整体缩小。外框带着 data-tile 和比例、语言、母版的记号（进场要读）。
 * 写法和桌面的 renderLiveTiles 一样，场景模块用同一套读法
 */
export function renderPhoneLiveTiles(
  wall: PhoneWall,
  rounds: readonly (readonly WallTile[])[],
): string {
  return wall.tiles
    .map((slot) => {
      const faces = rounds
        .map((round, face) => {
          const shown = round[slot.index]!;
          return `<div data-face="${face}" style="position: absolute; left: 0; top: 0; width: ${slot.width}px; height: ${slot.height}px; overflow: hidden; background: ${shown.background}; color: ${shown.color}"${face === 0 ? '' : ' hidden'}><div style="position: absolute; left: 0; top: 0; width: ${shown.width}px; height: ${shown.height}px; transform-origin: 0 0; transform: scale(${slot.scale.toFixed(4)})">${shown.html}</div></div>`;
        })
        .join('');
      return `<div${tileData(rounds[0]![slot.index]!)} style="left: ${slot.left}px; top: ${slot.top}px; width: ${slot.width}px; height: ${slot.height}px">${faces}<i data-shade></i></div>`;
    })
    .join('\n');
}

/**
 * 手机上动效要读的数：三轮的赢家怎么抬（原地放大 1.12 倍，不挪位置），「胜出」标签在哪（右上角对齐的那一点，
 * 和静态帧一样取整），各段时长照 rounds.json 的 timingMs，不改。
 * 赢家的 index 是它在手机这面墙里排第几格（mobile.json 的顺序，场景模块按页面上的顺序读），不是桌面的格号
 */
export function phoneRenewMotionData(
  wall: PhoneWall,
  timing: RenewTiming,
): RenewMotionData {
  const winners = wall.winners.map((desktopIndex, round): RoundWinner => {
    const index = wall.tiles.findIndex((tile) => tile.index === desktopIndex);
    const slot = wall.tiles[index]!;
    const badge = phoneBadgePosition(wall, round + 1);
    const grow = wall.liftScale;
    return {
      index,
      transformOrigin: '50% 50%',
      translate: [0, 0],
      scale: grow,
      liftedBox: {
        left: slot.left - (slot.width * (grow - 1)) / 2,
        top: slot.top - (slot.height * (grow - 1)) / 2,
        width: slot.width * grow,
        height: slot.height * grow,
      },
      badge: {
        right: wall.canvas.width - badge.right,
        top: badge.top,
        onLightBackground: wall.badgeOnLight[round] ?? false,
      },
    };
  });
  return {
    winners,
    timing,
    phone: { short: wall.short, badgeInset: wall.badgeInset },
  };
}
