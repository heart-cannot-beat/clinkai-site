// 站点上的版本墙。构建时从设计侧的定稿数据读一次。
// versionWall 是第 1 轮（tiles.json）：页面上的计数（版本数、语言数、尺寸数）读它的 counts，不手写。
// renewingWall 是首页版本墙那一屏会自己翻新的三轮：第 1 轮就是 versionWall，第 2、3 轮读 rounds.json。
// phoneWall、phoneWallRounds 是手机上那面墙（P-02，mobile.json）：27 格，三轮的内容和桌面同一格同一轮一样，
// 只是图按手机上的大小挑尺寸。
// 墙里的图走站点统一的图片管线（src/media/）：AVIF 和 WebP、多尺寸、延迟加载。

import designMobile from '../../design/wall/mobile.json';
import designRounds from '../../design/wall/rounds.json';
import designWall from '../../design/wall/tiles.json';
import {
  pictureHtml,
  preparePicture,
  type PreparedPicture,
} from '../media/picture';
import {
  buildPhoneRounds,
  buildPhoneWall,
  type DesignPhoneWall,
} from './phone';
import { buildRenewingWall, renewImageFiles, type DesignRounds } from './renew';
import {
  buildWall,
  type DesignTile,
  type WallImageRenderer,
  type WallTile,
} from './wall';

const rounds: DesignRounds = designRounds;

// 先把墙里用到的图都转好（构建时，异步），输出小图时再按每张图的显示大小写 sizes
const pictures = new Map<string, PreparedPicture>(
  await Promise.all(
    renewImageFiles(designWall, rounds).map(
      async (file) => [file, await preparePicture(file)] as const,
    ),
  ),
);

function pictureOf(file: string): PreparedPicture {
  const picture = pictures.get(file);
  if (!picture) throw new Error(`版本墙的图没有登记：${file}`);
  return picture;
}

const sitePicture: WallImageRenderer = ({ file, ...options }) =>
  pictureHtml(pictureOf(file), options);

export const versionWall = buildWall(designWall, sitePicture);

export const renewingWall = buildRenewingWall(designWall, rounds, sitePicture);

export const phoneWall = buildPhoneWall(
  designMobile as DesignPhoneWall,
  renewingWall,
);

/** 手机上一格里的图：桌面那一格整体缩 scale 倍，图按缩完的大小挑尺寸，sizes 按手机写 */
const phonePicture =
  (scale: number): WallImageRenderer =>
  ({ file, style, width, height }) =>
    pictureHtml(pictureOf(file), {
      style,
      width: width * scale,
      height: height === undefined ? undefined : height * scale,
      phone: true,
    });

/** 三轮的设计稿小图（第 1 轮是 tiles.json），renew.ts 里已经核对过 */
const designTiles: readonly (readonly DesignTile[])[] = [
  designWall.tiles,
  ...rounds.rounds.slice(1).map((round) => round.tiles as DesignTile[]),
];

/** 手机上那面墙的三轮：按桌面的格号放，只有手机上用到的 27 格有东西 */
export const phoneWallRounds: readonly (readonly WallTile[])[] =
  buildPhoneRounds(phoneWall, designTiles, phonePicture);
