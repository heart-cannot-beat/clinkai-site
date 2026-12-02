// 首页第 2 屏「版本墙：自己翻新」的动法（W-01，#54）：design/motion.md「02 版本墙：自己翻新」。
// 这里只有数和公式，不碰页面：给这一屏自己的时间（毫秒），算出每一格显示哪一面、翻到哪、多暗，
// 赢家抬多高、「胜出」露出多少、计数块写几。页面怎么改在 02-wall-renew.scene.ts。
//
// 画面只由时间决定：同一个时刻画出来一样。唯一的例外是图片：轮到哪一格翻、它要翻成的那一面的图还没到，
// 这一格先不翻，到了再翻（motion.md「其余」）。所以排程还要知道每一面的图是什么时候到的（FaceReady），
// 图都提前到了的时候（正常情况），排程就是固定的。
//
// 各段的时长、赢家的数在 design/wall/rounds.json（timingMs、每轮的 winner），这里不另写一份；
// 缓动曲线、压暗的程度、标签弹出的样子照小样 design/motion/wall-renew-prototype/ 的样式和脚本。
// 进场的飞法就是原来第 2 屏的那一套（wall-motion.ts，以 design/motion/wall-prototype/ 为准），
// 只把滚动进度换成时间：p =（时间 − entranceDelay）÷ entranceFlight。

import type { RenewTiming, RoundWinner } from '../wall/renew';
import {
  planWallMotion,
  rnd,
  WALL_DESKTOP,
  wallFrame,
  type WallFrame,
  type WallGeometry,
  type WallMotionPlan,
  type WallMotionTile,
} from './wall-motion';

// ---------- 缓动 ----------

/** CSS 的 cubic-bezier()：给时间走过的比例，求进度 */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): (x: number) => number {
  const curve = (a: number, b: number, t: number) =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  const slope = (t: number) =>
    3 * (1 - t) * (1 - t) * x1 +
    6 * (1 - t) * t * (x2 - x1) +
    3 * t * t * (1 - x2);
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    // 先用牛顿法找 t，不收敛再二分
    let t = x;
    for (let i = 0; i < 8; i += 1) {
      const error = curve(x1, x2, t) - x;
      if (Math.abs(error) < 1e-7) return curve(y1, y2, t);
      const d = slope(t);
      if (Math.abs(d) < 1e-6) break;
      t -= error / d;
    }
    let low = 0;
    let high = 1;
    t = x;
    for (let i = 0; i < 40; i += 1) {
      const value = curve(x1, x2, t);
      if (Math.abs(value - x) < 1e-7) break;
      if (value < x) low = t;
      else high = t;
      t = (low + high) / 2;
    }
    return curve(y1, y2, t);
  };
}

/** CSS 的 ease：小样里变暗、投影、标签收起都用它 */
export const EASE = cubicBezier(0.25, 0.1, 0.25, 1);
/** 小样 .t.lift 的 transform 和计数 tick 动画：cubic-bezier(.2,.8,.2,1) */
export const LIFT_EASE = cubicBezier(0.2, 0.8, 0.2, 1);
/** 小样 .pill.on 的 transform：cubic-bezier(.2,1.5,.4,1)，会冲过头一点再回来 */
export const BADGE_POP_EASE = cubicBezier(0.2, 1.5, 0.4, 1);

const inCubic = (t: number) => t * t * t;
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** 从 at 起、用 duration 走完的比例 */
const since = (time: number, at: number, duration: number) =>
  clamp01((time - at) / duration);

// ---------- 小样里的常量（rounds.json 的 timingMs 没写的那几样） ----------

/** 变暗到底：grayscale(.7) brightness(.5)（小样 .t.dim） */
export const DIM_GRAYSCALE = 0.7;
export const DIM_BRIGHTNESS = 0.5;
/** 翻的时候：透视 1000px，侧对镜头时最暗（压暗层不透明度 0.62）、最小（0.95） */
export const TURN_PERSPECTIVE = 1000;
/** 手机上翻的时候的透视（P-02）：和手机静态帧里翻到一半的那几格一样 */
export const TURN_PERSPECTIVE_PHONE = 700;
const TURN_SHADE = 0.62;
const TURN_SHRINK = 0.05;
/** 翻新的出发时刻：每格的固定小偏差用 rnd(序号 + 轮次 × 17) 算 */
const WAVE_SEED = 17;
/** 赢家抬起来的投影：0 30px 70px rgba(0,0,0,.6)（小样 .t.up） */
export const LIFT_SHADOW = { y: 30, blur: 70, alpha: 0.6 } as const;
/** 手机上抬起来的投影（design/wall/mobile.json 的 lift：0 24px 56px rgba(0,0,0,0.6)） */
export const LIFT_SHADOW_PHONE = { y: 24, blur: 56, alpha: 0.6 } as const;
/** 「胜出」：出现时透明度 350ms；收起时透明度 250ms、位置 300ms；收着的样子是往下 10px、缩到 0.7 */
const BADGE_FADE_IN = 350;
const BADGE_FADE_OUT = 250;
const BADGE_DROP = 300;
export const BADGE_FROM = { y: 10, scale: 0.7 } as const;
/** 计数块第二行换句子：淡出、淡入各 280ms */
const CAPTION_FADE = 280;
/** 轮数换的时候新数字从下面滑上来：起点往下 0.45em */
export const TICK_FROM_EM = 0.45;

// ---------- 出发前定好的 ----------

/** 一轮怎么翻 */
export interface RenewRoundPlan {
  winner: RoundWinner;
  /** 翻新开始以后，每格晚多少毫秒开始翻；赢家自己不翻，是 null */
  delays: readonly (number | null)[];
  /** 翻的方向：在赢家左边的往一侧转（−1），右边的往另一侧（1），像被赢家往外推开 */
  directions: readonly (1 | -1)[];
}

export interface RenewPlan {
  tiles: readonly WallMotionTile[];
  /** 进场：原来第 2 屏的飞法 */
  entrance: WallMotionPlan;
  timing: RenewTiming;
  /** 三轮 */
  rounds: readonly RenewRoundPlan[];
}

const centerOf = (tile: WallMotionTile) =>
  [tile.left + tile.width / 2, tile.top + tile.height / 2] as const;

export function planWallRenew(
  tiles: readonly WallMotionTile[],
  winners: readonly RoundWinner[],
  timing: RenewTiming,
  geometry: WallGeometry = WALL_DESKTOP,
): RenewPlan {
  const rounds = winners.map((winner, round): RenewRoundPlan => {
    const seed = tiles[winner.index];
    if (!seed)
      throw new Error(`第 ${round + 1} 轮的赢家不在墙里：${winner.index}`);
    const [wx, wy] = centerOf(seed);
    const distances = tiles.map((tile) => {
      const [x, y] = centerOf(tile);
      return Math.hypot(x - wx, y - wy);
    });
    // 最远那张：赢家自己不算（小样的 rest）
    const farthest = Math.max(
      ...distances.filter((_, index) => index !== winner.index),
    );
    return {
      winner,
      // 离赢家中心的距离 ÷ 最远那张的距离 × waveSpread，再加 0 到 waveJitter 的固定小偏差
      delays: distances.map((distance, index) =>
        index === winner.index
          ? null
          : (distance / farthest) * timing.waveSpread +
            rnd(index + round * WAVE_SEED) * timing.waveJitter,
      ),
      directions: tiles.map((tile) => (centerOf(tile)[0] < wx ? -1 : 1)),
    };
  });
  return {
    tiles,
    entrance: planWallMotion(tiles, geometry),
    timing,
    rounds,
  };
}

/** 进场结束、循环开始的时刻 */
export const loopStart = (timing: RenewTiming) =>
  timing.entranceDelay + timing.entranceFlight;

// ---------- 排程 ----------

/**
 * 某一格的某一面（0、1、2 是第 1、2、3 轮）的图是什么时候到齐的（这一屏自己的时间，毫秒）。
 * 还没到齐是 undefined；没有图的面、一开始就到齐了的是 -Infinity。
 */
export type FaceReady = (tile: number, face: number) => number | undefined;

/** 循环里的一轮，各个时刻都是这一屏自己的时间（毫秒） */
export interface RoundSchedule {
  /** 进场之后的第几轮，从 0 数 */
  n: number;
  /** 这一轮是三轮里的哪一轮（0、1、2），翻过去以后是 next */
  round: number;
  next: number;
  start: number;
  /** 选出一张：其余变暗、赢家抬起来 */
  pickAt: number;
  /** 翻新开始：轮数加一 */
  waveAt: number;
  /** 每格开始翻的时刻。赢家是 null；要翻成的那一面的图还没到，是 Infinity */
  turnStarts: readonly (number | null)[];
  /** 最后一格翻完；还有没翻的就是 Infinity，后面几个时刻也跟着是 Infinity */
  waveEnd: number;
  /** 赢家落回原位，「胜出」收起 */
  dropAt: number;
  /** 赢家落定：下一轮的画面里它还是这一张 */
  settleAt: number;
  /** 第 3 轮之后翻回第 1 轮，赢家自己也翻一次：它开始翻的时刻。别的轮是 null */
  winnerTurnAt: number | null;
  end: number;
}

export interface RenewSchedule {
  /** 第一次翻新开始的时刻：计数块第二行从这时起换句子 */
  firstWaveAt: number;
  /** time 落在哪一轮；进场中是 null */
  roundAt(time: number): RoundSchedule | null;
}

/**
 * 把循环排出来。图都到齐了的轮次排好就不再变，记下来；还有图没到的那一轮每次重排。
 * ready 只能越来越多地给出时刻，给出的时刻不再变（图到了就是到了）。
 */
export function createRenewSchedule(
  plan: RenewPlan,
  ready: FaceReady,
): RenewSchedule {
  const { timing } = plan;
  const settled: RoundSchedule[] = [];

  const at = (tile: number, face: number) => ready(tile, face) ?? Infinity;

  function computeRound(n: number, start: number): RoundSchedule {
    const round = n % plan.rounds.length;
    const next = (round + 1) % plan.rounds.length;
    const { winner, delays } = plan.rounds[round]!;
    const hold =
      round === 0 ? timing.holdBeforeFirstPick : timing.holdBeforePick;
    const pickAt = start + hold;
    const waveAt = pickAt + timing.lookAtWinner;
    const turnStarts = delays.map((delay, tile) =>
      delay === null ? null : Math.max(waveAt + delay, at(tile, next)),
    );
    const waveEnd =
      Math.max(...turnStarts.map((value) => value ?? -Infinity)) + timing.turn;
    const dropAt = waveEnd + timing.afterWave;
    const settleAt = dropAt + timing.afterDrop;
    const winnerTurnAt =
      next === 0 ? Math.max(settleAt, at(winner.index, 0)) : null;
    const end = winnerTurnAt === null ? settleAt : winnerTurnAt + timing.turn;
    return {
      n,
      round,
      next,
      start,
      pickAt,
      waveAt,
      turnStarts,
      waveEnd,
      dropAt,
      settleAt,
      winnerTurnAt,
      end,
    };
  }

  const first = loopStart(timing);
  return {
    firstWaveAt: first + timing.holdBeforeFirstPick + timing.lookAtWinner,
    roundAt(time) {
      if (time < first) return null;
      for (let k = settled.length - 1; k >= 0; k -= 1) {
        const round = settled[k]!;
        if (round.start <= time) {
          if (time < round.end) return round;
          break;
        }
      }
      let start = settled.length > 0 ? settled[settled.length - 1]!.end : first;
      for (;;) {
        const round = computeRound(settled.length, start);
        if (!Number.isFinite(round.end)) return round;
        settled.push(round);
        if (time < round.end) return round;
        start = round.end;
      }
    },
  };
}

// ---------- 一帧 ----------

/** 一格这一帧的样子 */
export interface TilePose {
  /** 显示哪一面：0、1、2 是第 1、2、3 轮 */
  face: number;
  /** 正在翻：绕竖轴转多少度、缩放、压暗层的不透明度。没在翻是 null */
  turn: { angle: number; scale: number; shade: number } | null;
  /** 变暗了多少：0 是全彩全亮，1 是 grayscale(0.7) brightness(0.5) */
  dim: number;
}

/** 抬着的赢家：变换原点、抬到几成（0 是原位，1 是 rounds.json 写的位置）、投影几成 */
export interface LiftPose {
  index: number;
  winner: RoundWinner;
  amount: number;
  shadow: number;
}

/** 「胜出」：右上角在哪、用哪种底，透明度，弹出到几成（0 是收着，1 是出全了，会冲过头一点） */
export interface BadgePose {
  right: number;
  top: number;
  ink: boolean;
  opacity: number;
  pop: number;
}

export interface CounterPose {
  /** 大数字：轮数 1、2、3 */
  round: number;
  /** 新数字滑上来走到几成；1 是停稳了 */
  tick: number;
  /** 第二行：进场时是「N 个版本，同一个创意 · 示例」，第一次翻新开始以后一直是「每一轮的结果……」 */
  caption: { kind: 'versions'; versions: number } | { kind: 'rounds' };
  captionOpacity: number;
}

export interface RenewFrame {
  /** 进场中每张怎么飞（墙保留 3D）；进场结束以后是 null，墙是平的 */
  entrance: WallFrame | null;
  tiles: TilePose[];
  lift: LiftPose | null;
  badge: BadgePose | null;
  counter: CounterPose;
}

const resting = (face: number): TilePose => ({ face, turn: null, dim: 0 });

/** 翻一次（turn 毫秒）走到 k 时的样子：前一半先慢后快转到 90 度，后一半从另一侧先快后慢转回来 */
function turnPose(k: number, direction: 1 | -1) {
  const angle =
    k < 0.5 ? 90 * inCubic(k * 2) : -90 * (1 - outCubic((k - 0.5) * 2));
  return {
    angle: angle * direction,
    scale: 1 - TURN_SHRINK * Math.sin(Math.PI * k),
    shade: Math.sin(Math.PI * k) * TURN_SHADE,
  };
}

function counterPose(
  schedule: RenewSchedule,
  round: RoundSchedule,
  time: number,
  versions: number,
  timing: RenewTiming,
): CounterPose {
  const waved = time >= round.waveAt;
  const first = schedule.firstWaveAt;
  let caption: CounterPose['caption'] = { kind: 'rounds' };
  let captionOpacity = 1;
  if (time < first + CAPTION_FADE) {
    caption = { kind: 'versions', versions };
    captionOpacity = 1 - EASE(since(time, first, CAPTION_FADE));
  } else if (time < first + 2 * CAPTION_FADE) {
    captionOpacity = EASE(since(time, first + CAPTION_FADE, CAPTION_FADE));
  }
  return {
    round: (waved ? round.next : round.round) + 1,
    tick: waved ? LIFT_EASE(since(time, round.waveAt, timing.counterTick)) : 1,
    caption,
    captionOpacity,
  };
}

/** 这一屏自己的时间 time（毫秒）时的样子 */
export function renewFrame(
  plan: RenewPlan,
  schedule: RenewSchedule,
  time: number,
): RenewFrame {
  const { timing } = plan;
  const versions = plan.tiles.length;
  const round = schedule.roundAt(time);

  if (!round) {
    const entrance = wallFrame(
      plan.entrance,
      since(time, timing.entranceDelay, timing.entranceFlight),
    );
    return {
      entrance,
      tiles: plan.tiles.map(() => resting(0)),
      lift: null,
      badge: null,
      counter: {
        round: 1,
        tick: 1,
        caption: { kind: 'versions', versions: entrance.versions },
        captionOpacity: 1,
      },
    };
  }

  const { winner, directions } = plan.rounds[round.round]!;
  const half = timing.turn / 2;

  const tiles = plan.tiles.map((_, index): TilePose => {
    if (index === winner.index) {
      // 赢家自己不翻：落定以后下一轮里它还是这一张。第 3 轮之后它也翻回第 1 轮
      const turnAt = round.winnerTurnAt;
      if (turnAt !== null) {
        if (time < turnAt) return resting(round.round);
        if (time >= turnAt + timing.turn) return resting(round.next);
        const k = (time - turnAt) / timing.turn;
        return {
          face: k >= 0.5 ? round.next : round.round,
          turn: k > 0 ? turnPose(k, 1) : null,
          dim: 0,
        };
      }
      return resting(time >= round.settleAt ? round.next : round.round);
    }

    const start = round.turnStarts[index]!;
    const swap = start + half;
    // 变暗：选出一张时 dimOthers 毫秒暗下去；翻到侧对镜头换画面的那一下，同样用 dimOthers 亮回来
    const dimmed = EASE(
      since(Math.min(time, swap), round.pickAt, timing.dimOthers),
    );
    const dim =
      time < swap
        ? dimmed
        : dimmed * (1 - EASE(since(time, swap, timing.dimOthers)));
    const k = (time - start) / timing.turn;
    return {
      face: time >= swap ? round.next : round.round,
      turn: k > 0 && k < 1 ? turnPose(k, directions[index]!) : null,
      dim,
    };
  });

  let lift: LiftPose | null = null;
  if (time >= round.pickAt && time < round.settleAt) {
    const up = (at: number, ease: (x: number) => number) =>
      ease(since(at, round.pickAt, timing.liftWinner));
    const amount =
      time < round.dropAt
        ? up(time, LIFT_EASE)
        : up(round.dropAt, LIFT_EASE) *
          (1 - LIFT_EASE(since(time, round.dropAt, timing.dropWinner)));
    const shadow =
      time < round.dropAt
        ? up(time, EASE)
        : up(round.dropAt, EASE) *
          (1 - EASE(since(time, round.dropAt, timing.dropWinner)));
    lift = { index: winner.index, winner, amount, shadow };
  }

  let badge: BadgePose | null = null;
  const shown = round.pickAt + timing.badgeDelay;
  const gone = round.dropAt + Math.max(BADGE_FADE_OUT, BADGE_DROP);
  if (time > shown && time < gone) {
    const opacityIn = (at: number) => EASE(since(at, shown, BADGE_FADE_IN));
    const popIn = (at: number) =>
      BADGE_POP_EASE(since(at, shown, timing.badgeIn));
    badge = {
      right: winner.badge.right,
      top: winner.badge.top,
      ink: winner.badge.onLightBackground,
      opacity:
        time < round.dropAt
          ? opacityIn(time)
          : opacityIn(round.dropAt) *
            (1 - EASE(since(time, round.dropAt, BADGE_FADE_OUT))),
      pop:
        time < round.dropAt
          ? popIn(time)
          : popIn(round.dropAt) *
            (1 - EASE(since(time, round.dropAt, BADGE_DROP))),
    };
  }

  return {
    entrance: null,
    tiles,
    lift,
    badge,
    counter: counterPose(schedule, round, time, versions, timing),
  };
}

// ---------- 写进样式的字符串 ----------

/** 去掉浮点数尾巴上的零碎 */
const num = (value: number, digits = 3) =>
  String(Number(value.toFixed(digits)) + 0);

export function dimFilter(dim: number): string {
  if (dim <= 0) return '';
  return `grayscale(${num(DIM_GRAYSCALE * dim)}) brightness(${num(1 - (1 - DIM_BRIGHTNESS) * dim)})`;
}

/**
 * 翻的时候的变换。perspective 默认是桌面的；手机上用 TURN_PERSPECTIVE_PHONE
 * （和手机静态帧里翻到一半的那几格一样，design/screens-mobile/02-wall-renew.html）
 */
export function turnTransform(
  turn: NonNullable<TilePose['turn']>,
  perspective: number = TURN_PERSPECTIVE,
): string {
  return `perspective(${perspective}px) rotateY(${num(turn.angle, 2)}deg) scale(${num(turn.scale)})`;
}

export function liftTransform(lift: LiftPose): string {
  const [x = 0, y = 0] = lift.winner.translate;
  const a = lift.amount;
  return `translate(${num(x * a, 2)}px, ${num(y * a, 2)}px) scale(${num(1 + (lift.winner.scale - 1) * a, 4)})`;
}

export function liftShadow(
  shadow: number,
  spec: { y: number; blur: number; alpha: number } = LIFT_SHADOW,
): string {
  if (shadow <= 0) return '';
  return `0 ${num(spec.y * shadow, 2)}px ${num(spec.blur * shadow, 2)}px rgba(0, 0, 0, ${num(spec.alpha * shadow)})`;
}

export function badgeTransform(pop: number): string {
  return `translate(-100%, ${num(BADGE_FROM.y * (1 - pop), 2)}px) scale(${num(BADGE_FROM.scale + (1 - BADGE_FROM.scale) * pop)})`;
}

export function tickTransform(tick: number): string {
  return tick >= 1 ? '' : `translateY(${num(TICK_FROM_EM * (1 - tick))}em)`;
}
