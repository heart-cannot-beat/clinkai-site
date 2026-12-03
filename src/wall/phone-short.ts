// 手机矮屏上的版本墙（P-02b，design/motion.md「手机版 · 矮屏」、wall/mobile.json 的 short）：
// 屏高 664 时那面 390×844 的墙整面缩到 0.88、往上挪 13.5（以 (195, 0) 为原点），664 到 844 之间和不缩过渡。
// 进场飞出来的格子都在缩放的那一层里，距离自然跟着缩；「胜出」标签在外面，不跟着缩，只跟着那一格的右上角走。
// 构建时（phone.ts）和场景模块（02-wall-renew.scene.ts）都用这几个函数，所以单放一个文件，不引构建时的东西。
import { between } from '../phone/short';

/** 屏高 664 时整面墙怎么缩（mobile.json 的 short） */
export interface PhoneWallShort {
  scale: number;
  translateY: number;
  origin: { x: number; y: number };
}

/**
 * 屏高在 u 处（src/phone/short.ts 的 shortness：844 是 0，664 是 1）整面墙缩到几倍、往上挪多少。
 * 写进样式的那一份在 PhoneWall.astro，跟着 --short-u 走，公式一样
 */
export function phoneWallShortAt(
  short: PhoneWallShort,
  u: number,
): { scale: number; translateY: number } {
  return {
    scale: between(1, short.scale, u),
    translateY: between(0, short.translateY, u),
  };
}

/** 墙上的一点（390×844 画面上的坐标）在整面墙缩完以后在哪 */
export function phoneWallPoint(
  short: PhoneWallShort,
  u: number,
  x: number,
  y: number,
): { x: number; y: number } {
  const { scale, translateY } = phoneWallShortAt(short, u);
  return {
    x: short.origin.x + (x - short.origin.x) * scale,
    y: short.origin.y + (y - short.origin.y) * scale + translateY,
  };
}

/**
 * 动效版「胜出」标签右上角那一点（场景模块写的 left、top）：动效数据里是 844 那一帧的，
 * 矮屏上照整面墙缩完以后那一格的右上角挪，离右、上照旧是 inset（标签不跟着缩）
 */
export function phoneLiveBadgePoint(
  short: PhoneWallShort,
  inset: { right: number; top: number },
  u: number,
  point: { right: number; top: number },
): { right: number; top: number } {
  if (u === 0) return point;
  const corner = phoneWallPoint(
    short,
    u,
    point.right + inset.right,
    point.top - inset.top,
  );
  return { right: corner.x - inset.right, top: corner.y + inset.top };
}
