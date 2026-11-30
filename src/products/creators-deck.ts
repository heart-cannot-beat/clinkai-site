// 产品页第 3 屏（ClinkAI Creators）：四条大小不一、互相压着的竖屏达人画面，对应四步（#56，取代原来的星图）。
// 静态帧：design/screens/page-products-creators.html。动法：design/motion.md「第 3 屏 ClinkAI Creators：
// 每个人往前走一步」和小样 design/motion/products-prototype/ 里 CREATORS 那一段。
// 四个位置的数（DECK_PLACES）只写在这一处，静态帧（ProductsCreatorsScreen.astro）和动效都从它算。
// 这里只有数和公式，不碰页面：给这一屏自己的时间（毫秒），算出八张卡片各在哪、多大、多灰、写什么字。
// 页面怎么改在 products-creators-deck.scene.ts。
//
// 画面只由时间决定，唯一的例外是图片：轮到谁进场而他的图还没到，这一步位置 0 先空着，
// 下一步再进来（motion.md「实现上的提醒」）。所以排程还要知道每位达人的图是什么时候到的。
// 账号名是设计侧编的示例；画面里的品牌都是虚构的。这一屏只出现达人画面，不出现任何数字。
import { cubicBezier, EASE } from '../home/wall-renew-motion';

export type DeckStatus = 'unknown' | 'wait' | 'ok';

/** 卡片在画布上的样子：左上角（没转之前）、宽、转角（绕中心）、去色、亮度 */
export interface DeckPose {
  x: number;
  y: number;
  w: number;
  turn: number;
  grey: number;
  bright: number;
}

/** 四个位置之一：卡片的样子，和写在卡片上的步骤、状态、账号名字号 */
export interface DeckPlace extends DeckPose {
  step: string;
  status: DeckStatus;
  statusLabel: string;
  /** 账号名的字号 */
  fs: number;
}

/** 四个位置，从左到右是四步（design/motion.md 第 3 屏的第一张表；字照 design/copy.md） */
export const DECK_PLACES: readonly DeckPlace[] = [
  {
    step: '找达人',
    status: 'unknown',
    statusLabel: '未知',
    x: 28,
    y: 298,
    w: 196,
    turn: -3,
    grey: 1,
    bright: 0.6,
    fs: 15,
  },
  {
    step: '发邀约',
    status: 'wait',
    statusLabel: '待确认',
    x: 204,
    y: 104,
    w: 244,
    turn: 2,
    grey: 0.45,
    bright: 0.8,
    fs: 17,
  },
  {
    step: '跟进确认',
    status: 'ok',
    statusLabel: '已确认',
    x: 556,
    y: 208,
    w: 336,
    turn: -2,
    grey: 0,
    bright: 0.95,
    fs: 20,
  },
  {
    step: '收作品',
    status: 'ok',
    statusLabel: '已确认',
    x: 876,
    y: -30,
    w: 524,
    turn: 0,
    grey: 0,
    bright: 1,
    fs: 30,
  },
];

/** 等着进场的在左边屏幕外：从这里淡入、移到位置 0 */
export const DECK_ENTER: DeckPose = {
  x: -250,
  y: 372,
  w: 170,
  turn: -6,
  grey: 1,
  bright: 0.5,
};
/** 收到作品的从位置 3 往右移到屏幕外，同时淡出 */
export const DECK_EXIT: DeckPose = {
  x: 1500,
  y: -10,
  w: 500,
  turn: 3,
  grey: 0,
  bright: 1,
};

/** 八位达人，按出场顺序（design/copy.md 第 3 屏的表）。画面都是 AI 生成的单张图 */
export const DECK_CREATORS: readonly { handle: string; image: string }[] = [
  { handle: '@slowmornings.co', image: 'ugc_dawn.jpg' },
  { handle: '@kenji.runs', image: 'ugc_halfmile.jpg' },
  { handle: '@noor.on.the.go', image: 'ugc_pebble.jpg' },
  { handle: '@trailvolt', image: 'ugc_field.jpg' },
  { handle: '@milesandroutes', image: 'ugc_acme.jpg' },
  { handle: '@juno.glow', image: 'ugc2_dew.jpg' },
  { handle: '@twocats.onesofa', image: 'ugc2_nibbl.jpg' },
  { handle: '@tidywithtess', image: 'ugc2_nook.jpg' },
];

/** 开场时（静态帧）每位达人在哪个位置；null 是在屏幕外等着 */
export const DECK_START: readonly (number | null)[] = [
  3,
  2,
  1,
  0,
  null,
  null,
  null,
  null,
];

/** 小样里的常量 */
export const DECK_TIMING = {
  /** 开头停多久（静态帧） */
  first: 1800,
  /** 每一位移动多久 */
  move: 1150,
  /** 走得最远的先动，后面的每隔这么久跟上一个 */
  gap: 240,
  /** 四个位置上各有一位，停多久 */
  hold: 3300,
  /** 离开时淡出、进来时淡入 */
  fade: 500,
  /** 移动到这一成时，「步骤加状态」那一行淡出，换成新位置的字，再淡入 */
  swapAt: 0.38,
  /** 那一行淡出、淡入各多久 */
  swapFade: 200,
  /** 开始淡出以后多久换字、开始淡入（小样里的 setTimeout 210） */
  swapAfter: 210,
} as const;

/** 每一步多久：四位依次动（每隔 240ms）、最后一位动完 1150ms，再停 3300ms，一共 5410ms */
export const DECK_STEP =
  DECK_TIMING.gap * 4 + DECK_TIMING.move + DECK_TIMING.hold;

/** 卡片里画面的推近：11 秒从 1 倍到 1.08 倍，再原路回来，一直循环；八张的起点各错开 1.7 秒 */
export const DECK_PUSH = { period: 11000, scale: 1.08, stagger: 1700 } as const;

/** 卡片是 9:16 的竖屏画面：高是宽的 16/9 */
export const deckCardHeight = (w: number): number => (w * 16) / 9;

/** 位置、大小、转角：先慢、中间快、再慢（小样的 cubic-bezier(.6,0,.2,1)） */
export const DECK_MOVE_EASE = cubicBezier(0.6, 0, 0.2, 1);
/** 去色和亮度、淡入淡出、换字：CSS 的 ease */
export const DECK_FADE_EASE = EASE;
/** 推近：CSS 的 ease-in-out */
export const DECK_PUSH_EASE = cubicBezier(0.42, 0, 0.58, 1);

/** 账号名和「步骤加状态」那一行在卡片里的位置：离左边 max(12, 宽 × 0.055)；位置 3 放在卡片底部 */
export interface DeckTagBox {
  left: number;
  top: number;
  fontSize: number;
}

export function deckTagBox(place: number): DeckTagBox {
  const { w, fs } = DECK_PLACES[place]!;
  const margin = Math.max(12, Math.round(w * 0.055));
  return {
    left: margin,
    top:
      place === 3
        ? Math.round(deckCardHeight(w) - margin - fs * 1.2 - 30)
        : margin,
    fontSize: fs,
  };
}

/** 卡片外框的样式。静态帧和动效用同一个写法（数不取整：静态帧的高照设计稿是「宽 × 16 ÷ 9」算出来的原数） */
export function deckCardStyle(pose: DeckPose): {
  width: string;
  height: string;
  transform: string;
  filter: string;
} {
  return {
    width: `${pose.w}px`,
    height: `${deckCardHeight(pose.w)}px`,
    transform: `translate(${pose.x}px,${pose.y}px) rotate(${pose.turn}deg)`,
    filter: `grayscale(${pose.grey}) brightness(${pose.bright})`,
  };
}

// ---------- 排程：每一步谁从哪到哪 ----------

/** 一位达人在一步里怎么动：to 是 'out' 时往右离开 */
export interface DeckMove {
  creator: number;
  from: number | null;
  to: number | 'out';
  start: number;
}

export interface DeckStepPlan {
  index: number;
  start: number;
  /** 这一步开始前每位达人在哪 */
  before: readonly (number | null)[];
  moves: readonly DeckMove[];
  /** 轮到进场、图却还没到的那位（这一步位置 0 空着） */
  skipped: number | null;
}

/** 一位达人的图是什么时候到的（这一屏自己的时间）；还没到是 undefined */
export type DeckImageReady = (creator: number) => number | undefined;

export interface DeckSchedule {
  /** 第 index 步（从 0 数）。time 是现在：进场那一位的图到没到，要到他该动的那一刻才定 */
  step(index: number, time: number): DeckStepPlan;
}

export function createDeckSchedule(readyAt: DeckImageReady): DeckSchedule {
  const { first, gap } = DECK_TIMING;
  // 已经定下来的步，和它们走完以后的样子
  const fixed: DeckStepPlan[] = [];
  let where = DECK_START.slice();
  let queue = DECK_START.flatMap((place, creator) =>
    place === null ? [creator] : [],
  );

  function plan(index: number, time: number, commit: boolean): DeckStepPlan {
    const start = first + index * DECK_STEP;
    // 走得最远的先动
    const order = [3, 2, 1, 0]
      .map((place) => where.indexOf(place))
      .filter((creator) => creator >= 0);
    const moves: DeckMove[] = order.map((creator, n) => {
      const from = where[creator]!;
      return {
        creator,
        from,
        to: from === 3 ? 'out' : from + 1,
        start: start + n * gap,
      };
    });
    const enterAt = start + order.length * gap;
    const next = queue[0];
    let skipped: number | null = null;
    if (next !== undefined && time >= enterAt) {
      const ready = readyAt(next);
      if (ready !== undefined && ready <= enterAt) {
        moves.push({ creator: next, from: null, to: 0, start: enterAt });
      } else {
        skipped = next;
      }
    }
    const step: DeckStepPlan = {
      index,
      start,
      before: where.slice(),
      moves,
      skipped,
    };
    if (commit) {
      const after = where.slice();
      const nextQueue = queue.slice();
      for (const move of moves) {
        if (move.from === null) nextQueue.shift();
        after[move.creator] = move.to === 'out' ? null : move.to;
      }
      // 离开的排到队尾（排在这一步进场的那位后面）
      for (const move of moves) {
        if (move.to === 'out') nextQueue.push(move.creator);
      }
      where = after;
      queue = nextQueue;
      fixed.push(step);
    }
    return step;
  }

  return {
    step(index, time) {
      while (fixed.length < index) {
        plan(fixed.length, Infinity, true);
      }
      if (fixed[index]) return fixed[index]!;
      // 这一步进场的那位该动了，才定下来；在那之前先不记
      const enterAt =
        first +
        index * DECK_STEP +
        where.filter((place) => place !== null).length * gap;
      return plan(index, time, time >= enterAt);
    },
  };
}

// ---------- 每一帧 ----------

export interface DeckCardFrame {
  pose: DeckPose;
  opacity: number;
  /** 层级：位置越靠后的压在越上面 */
  z: number;
  tag: DeckTagBox;
  /** 「步骤加状态」那一行写哪个位置的字，和它的不透明度 */
  words: number;
  rowOpacity: number;
  /** 画面推近到几倍 */
  push: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function lerpPose(a: DeckPose, b: DeckPose, move: number, fade: number) {
  return {
    x: lerp(a.x, b.x, move),
    y: lerp(a.y, b.y, move),
    w: lerp(a.w, b.w, move),
    turn: lerp(a.turn, b.turn, move),
    grey: lerp(a.grey, b.grey, fade),
    bright: lerp(a.bright, b.bright, fade),
  };
}

const poseOf = (place: number): DeckPose => {
  const { x, y, w, turn, grey, bright } = DECK_PLACES[place]!;
  return { x, y, w, turn, grey, bright };
};

/** 第 creator 位达人的画面推近到几倍（CSS 动画 push 11s ease-in-out infinite alternate，起点错开） */
export function deckPush(creator: number, time: number): number {
  const { period, scale, stagger } = DECK_PUSH;
  const t = Math.max(0, time + creator * stagger);
  const iteration = Math.floor(t / period);
  const progress = (t % period) / period;
  const directed = iteration % 2 === 0 ? progress : 1 - progress;
  return 1 + (scale - 1) * DECK_PUSH_EASE(directed);
}

function waiting(creator: number, time: number): DeckCardFrame {
  return {
    pose: DECK_ENTER,
    opacity: 0,
    z: 0,
    tag: deckTagBox(0),
    words: 0,
    rowOpacity: 1,
    push: deckPush(creator, time),
  };
}

function still(place: number, creator: number, time: number): DeckCardFrame {
  return {
    pose: poseOf(place),
    opacity: 1,
    z: place + 1,
    tag: deckTagBox(place),
    words: place,
    rowOpacity: 1,
    push: deckPush(creator, time),
  };
}

function moving(move: DeckMove, time: number): DeckCardFrame {
  const { move: duration, fade, swapAt, swapFade, swapAfter } = DECK_TIMING;
  const u = time - move.start;
  const push = deckPush(move.creator, time);
  if (u < 0) {
    return move.from === null
      ? waiting(move.creator, time)
      : still(move.from, move.creator, time);
  }
  const k = clamp01(u / duration);
  const from = move.from === null ? DECK_ENTER : poseOf(move.from);
  const to = move.to === 'out' ? DECK_EXIT : poseOf(move.to);
  const pose = lerpPose(from, to, DECK_MOVE_EASE(k), DECK_FADE_EASE(k));

  if (move.to === 'out') {
    // 离开：字不换，层级不变，淡出
    return {
      pose,
      opacity: 1 - DECK_FADE_EASE(clamp01(u / fade)),
      z: 4,
      tag: deckTagBox(3),
      words: 3,
      rowOpacity: 1,
      push,
    };
  }
  if (move.from === null) {
    // 进来：从左边屏幕外淡入，落到位置 0，字一开始就是位置 0 的
    return {
      pose,
      opacity: DECK_FADE_EASE(clamp01(u / fade)),
      z: 1,
      tag: deckTagBox(0),
      words: 0,
      rowOpacity: 1,
      push,
    };
  }
  // 往前一个位置：账号名的字号和位置跟着卡片一起变；移动到 38% 时换「步骤加状态」那一行
  const a = deckTagBox(move.from);
  const b = deckTagBox(move.to);
  const t = DECK_MOVE_EASE(k);
  const swap = u - swapAt * duration;
  let words = move.from;
  let rowOpacity = 1;
  if (swap >= swapAfter) {
    words = move.to;
    rowOpacity = DECK_FADE_EASE(clamp01((swap - swapAfter) / swapFade));
  } else if (swap >= 0) {
    rowOpacity = 1 - DECK_FADE_EASE(clamp01(swap / swapFade));
  }
  return {
    pose,
    opacity: 1,
    z: move.to + 1,
    tag: {
      left: lerp(a.left, b.left, t),
      top: lerp(a.top, b.top, t),
      fontSize: lerp(a.fontSize, b.fontSize, t),
    },
    words,
    rowOpacity,
    push,
  };
}

/** 这一屏自己的时间 time 时，八张卡片各是什么样（下标是达人的出场顺序） */
export function deckFrame(
  schedule: DeckSchedule,
  time: number,
): DeckCardFrame[] {
  if (time < DECK_TIMING.first) {
    return DECK_START.map((place, creator) =>
      place === null ? waiting(creator, time) : still(place, creator, time),
    );
  }
  const index = Math.floor((time - DECK_TIMING.first) / DECK_STEP);
  const step = schedule.step(index, time);
  return step.before.map((place, creator) => {
    const move = step.moves.find((m) => m.creator === creator);
    if (move) return moving(move, time);
    return place === null
      ? waiting(creator, time)
      : still(place, creator, time);
  });
}
