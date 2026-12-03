// 产品页第 3 屏（ClinkAI Creators）：四条大小不一、互相压着的竖屏达人画面，对应四步（#56，取代原来的星图）。
// 静态帧：design/screens/page-products-creators.html。动法：design/motion.md「第 3 屏 ClinkAI Creators：
// 每个人往前走一步」和小样 design/motion/products-prototype/ 里 CREATORS 那一段。
// 四个位置的数（DECK_PLACES）只写在这一处，静态帧（ProductsCreatorsScreen.astro）和动效都从它算。
// 这里只有数和公式，不碰页面：给这一屏自己的时间（毫秒），算出八张卡片各在哪、多大、多灰、写什么字。
// 页面怎么改在 products-creators-deck.scene.ts。
//
// 画面只由时间决定，唯一的例外是图片：轮到谁进场而他的图（平时的内容）还没到，这一步位置 0 先空着，
// 下一步再进来（motion.md「实现上的提醒」）。所以排程还要知道每位达人的图是什么时候到的。
// 每位达人两个画面（#78，12-02 用户定）：前三步是 TA 平时发的内容（没有产品），走到「收作品」
// 往上一滑换成带货作品。带货作品只在位置 3 露出来。
// 账号名是设计侧编的示例；画面里的品牌都是虚构的。这一屏只出现达人画面，不出现任何数字。
import { cubicBezier, EASE } from '../home/wall-renew-motion';
import { between } from '../phone/short';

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
    // 「已交稿」和「已确认」同一个绿点（12-02 起，#78：原来最后两步都写「已确认」，看不出作品到没到）
    step: '收作品',
    status: 'ok',
    statusLabel: '已交稿',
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

/** 一位达人：账号名和两个画面（#78，12-02 用户定） */
export interface DeckCreator {
  handle: string;
  /** 前三步（找达人、发邀约、跟进确认）：TA 平时发的内容，画面里没有任何产品 */
  daily: string;
  /** 第四步「收作品」：带货作品。有视频的，这是视频的封面 */
  work: string;
  /** 带货作品是在播的视频：src/assets/video/ 里的文件名，不带扩展名 */
  video?: string;
}

/**
 * 八位达人，按出场顺序（design/copy.md 第 3 屏的八位达人表）。画面都是 AI 生成的单张图，
 * 只有 @meili.mornings 的带货作品是视频 creator-dew（12-02 起顶替 @noor.on.the.go）
 */
export const DECK_CREATORS: readonly DeckCreator[] = [
  {
    handle: '@slowpour.sunday',
    daily: 'ugc_daily_slowpour.jpg',
    work: 'ugc_dawn.jpg',
  },
  {
    handle: '@meili.mornings',
    daily: 'ugc_daily_meili.jpg',
    work: 'ugc_dew_video.jpg',
    video: 'creator-dew',
  },
  {
    handle: '@kenji.runs',
    daily: 'ugc_daily_kenji.jpg',
    work: 'ugc_halfmile.jpg',
  },
  {
    handle: '@campfire.amps',
    daily: 'ugc_daily_campfire.jpg',
    work: 'ugc_field.jpg',
  },
  {
    handle: '@chargedmiles.co',
    daily: 'ugc_daily_chargedmiles.jpg',
    work: 'ugc_acme.jpg',
  },
  {
    handle: '@three.drops.daily',
    daily: 'ugc_daily_threedrops.jpg',
    work: 'ugc2_dew.jpg',
  },
  {
    handle: '@twocats.onesofa',
    daily: 'ugc_daily_twocats.jpg',
    work: 'ugc2_nibbl.jpg',
  },
  {
    handle: '@sweptandsorted',
    daily: 'ugc_daily_swept.jpg',
    work: 'ugc2_nook.jpg',
  },
];

/** 带货作品只在这个位置（收作品）露出来 */
export const DECK_WORK_PLACE = 3;
/** 走到这个位置（跟进确认）时预取带货作品；@meili.mornings 的视频也是这时开始加载 */
export const DECK_PREFETCH_PLACE = 2;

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

/**
 * 卡片里画面的推近：11 秒从 1 倍到 1.08 倍，再原路回来，一直循环；八位的起点各错开 1.7 秒。
 * 两个画面一起推近，换画面不打断（#78）
 */
export const DECK_PUSH = { period: 11000, scale: 1.08, stagger: 1700 } as const;

/**
 * 换画面（#78）：从位置 2 走向 3、移动到 swapAt（38%）时，和换字同一刻，
 * 平时的内容往上滑出卡片，带货作品从卡片下沿滑上来，两层一起走 420ms（小样的 .pic transition）
 */
export const DECK_SLIDE = { duration: 420 } as const;

/** 卡片是 9:16 的竖屏画面：高是宽的 16/9 */
export const deckCardHeight = (w: number): number => (w * 16) / 9;

/** 位置、大小、转角：先慢、中间快、再慢（小样的 cubic-bezier(.6,0,.2,1)） */
export const DECK_MOVE_EASE = cubicBezier(0.6, 0, 0.2, 1);
/** 去色和亮度、淡入淡出、换字：CSS 的 ease */
export const DECK_FADE_EASE = EASE;
/** 推近：CSS 的 ease-in-out */
export const DECK_PUSH_EASE = cubicBezier(0.42, 0, 0.58, 1);
/** 换画面：cubic-bezier(0.3, 0, 0.2, 1)（小样的 .cc .pic） */
export const DECK_SLIDE_EASE = cubicBezier(0.3, 0, 0.2, 1);

/**
 * 两个画面各往下错开几成卡片高（百分比，负数是往上）。work 是带货作品滑上来了几成：
 * 0 时平时的内容在卡片里、带货作品整个在卡片下面；1 时平时的内容整个在卡片上面、带货作品在卡片里
 */
export function deckShotOffsets(work: number): {
  daily: number;
  work: number;
} {
  // 「|| 0」：work 为 0 时算出来是 -0，写成 0
  return { daily: -work * 100 || 0, work: (1 - work) * 100 };
}

/** 一个画面错开 offset 成时的 transform；0 是不错开（不写） */
export function deckShotTransform(offset: number): string {
  return offset === 0 ? '' : `translateY(${Math.round(offset * 1000) / 1000}%)`;
}

/** 账号名和「步骤加状态」那一行在卡片里的位置：离左边 max(12, 宽 × 0.055)；位置 3 放在卡片底部 */
export interface DeckTagBox {
  left: number;
  top: number;
  fontSize: number;
  /** 「步骤加状态」那一行的字号：手机上跟着位置变（P-02），桌面上不写（导航字号） */
  stepSize?: number;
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
  /**
   * 带货作品滑上来了几成（#78）：0 是平时的内容，1 是带货作品。
   * 只有从位置 2 走向 3 时在两者之间；在位置 3 和从位置 3 离开的路上是 1，离开以后放回 0
   */
  work: number;
  /** 在哪个位置，或者正往哪个位置走；在屏幕外等着、正在离开是 null。用来定什么时候预取带货作品 */
  toward: number | null;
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

/**
 * 一套位置：桌面（1440 的画布）或手机（390 宽，P-02）。四个位置、进场和离开的样子、字的位置、卡片外框的写法
 */
export interface DeckGeometry {
  places: readonly DeckPlace[];
  enter: DeckPose;
  exit: DeckPose;
  tagBox(place: number): DeckTagBox;
  cardStyle(pose: DeckPose): {
    width: string;
    height: string;
    transform: string;
    filter: string;
  };
}

const poseOf = (geometry: DeckGeometry, place: number): DeckPose => {
  const { x, y, w, turn, grey, bright } = geometry.places[place]!;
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

function waiting(
  geometry: DeckGeometry,
  creator: number,
  time: number,
): DeckCardFrame {
  return {
    pose: geometry.enter,
    opacity: 0,
    z: 0,
    tag: geometry.tagBox(0),
    words: 0,
    rowOpacity: 1,
    push: deckPush(creator, time),
    work: 0,
    toward: null,
  };
}

function still(
  geometry: DeckGeometry,
  place: number,
  creator: number,
  time: number,
): DeckCardFrame {
  return {
    pose: poseOf(geometry, place),
    opacity: 1,
    z: place + 1,
    tag: geometry.tagBox(place),
    words: place,
    rowOpacity: 1,
    push: deckPush(creator, time),
    work: place === DECK_WORK_PLACE ? 1 : 0,
    toward: place,
  };
}

function moving(
  geometry: DeckGeometry,
  move: DeckMove,
  time: number,
): DeckCardFrame {
  const { move: duration, fade, swapAt, swapFade, swapAfter } = DECK_TIMING;
  const u = time - move.start;
  const push = deckPush(move.creator, time);
  if (u < 0) {
    return move.from === null
      ? waiting(geometry, move.creator, time)
      : still(geometry, move.from, move.creator, time);
  }
  const k = clamp01(u / duration);
  const from =
    move.from === null ? geometry.enter : poseOf(geometry, move.from);
  const to = move.to === 'out' ? geometry.exit : poseOf(geometry, move.to);
  const pose = lerpPose(from, to, DECK_MOVE_EASE(k), DECK_FADE_EASE(k));

  if (move.to === 'out') {
    // 离开：字不换，层级不变，淡出。还是带货作品，走完（早就淡没了）不带过渡地放回平时的内容
    return {
      pose,
      opacity: 1 - DECK_FADE_EASE(clamp01(u / fade)),
      z: 4,
      tag: geometry.tagBox(3),
      words: 3,
      rowOpacity: 1,
      push,
      work: u < duration ? 1 : 0,
      toward: null,
    };
  }
  if (move.from === null) {
    // 进来：从左边屏幕外淡入，落到位置 0，字一开始就是位置 0 的；画面是平时的内容
    return {
      pose,
      opacity: DECK_FADE_EASE(clamp01(u / fade)),
      z: 1,
      tag: geometry.tagBox(0),
      words: 0,
      rowOpacity: 1,
      push,
      work: 0,
      toward: 0,
    };
  }
  // 往前一个位置：账号名的字号和位置跟着卡片一起变；移动到 38% 时换「步骤加状态」那一行
  const a = geometry.tagBox(move.from);
  const b = geometry.tagBox(move.to);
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
  // 走到「收作品」：和那一行开始换字同一刻，带货作品往上滑进来（#78）。别的步不换画面
  const work =
    move.to === DECK_WORK_PLACE
      ? DECK_SLIDE_EASE(clamp01(swap / DECK_SLIDE.duration))
      : 0;
  return {
    pose,
    opacity: 1,
    z: move.to + 1,
    tag: {
      left: lerp(a.left, b.left, t),
      top: lerp(a.top, b.top, t),
      fontSize: lerp(a.fontSize, b.fontSize, t),
      ...(a.stepSize === undefined || b.stepSize === undefined
        ? {}
        : { stepSize: lerp(a.stepSize, b.stepSize, t) }),
    },
    words,
    rowOpacity,
    push,
    work,
    toward: move.to,
  };
}

/**
 * 这一屏自己的时间 time 时，八张卡片各是什么样（下标是达人的出场顺序）。
 * geometry 是按哪一套位置（默认桌面；手机是 DECK_PHONE），走法和时间两边一样
 */
export function deckFrame(
  schedule: DeckSchedule,
  time: number,
  geometry: DeckGeometry = DECK_DESKTOP,
): DeckCardFrame[] {
  if (time < DECK_TIMING.first) {
    return DECK_START.map((place, creator) =>
      place === null
        ? waiting(geometry, creator, time)
        : still(geometry, place, creator, time),
    );
  }
  const index = Math.floor((time - DECK_TIMING.first) / DECK_STEP);
  const step = schedule.step(index, time);
  return step.before.map((place, creator) => {
    const move = step.moves.find((m) => m.creator === creator);
    if (move) return moving(geometry, move, time);
    return place === null
      ? waiting(geometry, creator, time)
      : still(geometry, place, creator, time);
  });
}

// ---------- 手机（P-02，design/motion.md「手机版 · 产品页第 3 屏 ClinkAI Creators」） ----------

/** 手机上一个位置：比桌面多一个「步骤加状态」那一行的字号 */
export interface DeckPhonePlace extends DeckPlace {
  /** 「步骤加状态」那一行的字号 */
  stepFs: number;
}

/**
 * 手机上的四个位置：三张小的在左边从上往下，最大的在右边。坐标是 390 宽画面上的像素，
 * 含义和桌面那张表一样（没转之前的左上角，绕中心转，高是宽的 16/9）。步骤、状态的字和桌面一样
 */
export const DECK_PHONE_PLACES: readonly DeckPhonePlace[] = [
  {
    ...DECK_PLACES[0]!,
    x: 8,
    y: 72,
    w: 96,
    turn: -3,
    grey: 1,
    bright: 0.6,
    fs: 11,
    stepFs: 10,
  },
  {
    ...DECK_PLACES[1]!,
    x: 46,
    y: 150,
    w: 112,
    turn: 2,
    grey: 0.45,
    bright: 0.8,
    fs: 12,
    stepFs: 11,
  },
  {
    ...DECK_PLACES[2]!,
    x: 20,
    y: 290,
    w: 152,
    turn: -2,
    grey: 0,
    bright: 0.95,
    fs: 14,
    stepFs: 12,
  },
  {
    ...DECK_PLACES[3]!,
    x: 184,
    y: 72,
    w: 206,
    turn: 0,
    grey: 0,
    bright: 1,
    fs: 18,
    stepFs: 12,
  },
];

/** 手机上进场：从左边屏幕外淡入，落到位置 0 */
export const DECK_PHONE_ENTER: DeckPose = {
  x: -120,
  y: 100,
  w: 70,
  turn: -6,
  grey: 1,
  bright: 0.5,
};

/** 手机上离开：从位置 3 往右移到屏幕外，同时淡出 */
export const DECK_PHONE_EXIT: DeckPose = {
  x: 420,
  y: 60,
  w: 200,
  turn: 3,
  grey: 0,
  bright: 1,
};

/**
 * 手机上账号名和「步骤加状态」那一行在卡片里的位置，照 design/screens-mobile/page-products-creators.html 那一帧：
 * 离左边、顶边 7、8、10、13；位置 3 放在卡片底部（离底 74，取整到 292）。
 * motion.md「手机版 · 产品页第 3 屏」12-03 起也直接写这四个数（原来的公式在位置 1 算出 7，#95）。
 */
const DECK_PHONE_TAG_EDGES = [7, 8, 10, 13] as const;

/** 位置 3 的那一行离卡片底边多远 */
export const DECK_PHONE_WORK_TAG_BOTTOM = 74;

export function deckPhoneTagBox(place: number): DeckTagBox {
  return deckPhoneGeometry(0).tagBox(place);
}

/** 手机上卡片外框的样式：高照那一帧写到一位小数（宽 × 16 ÷ 9） */
export function deckPhoneCardStyle(pose: DeckPose): {
  width: string;
  height: string;
  transform: string;
  filter: string;
} {
  const style = deckCardStyle(pose);
  return {
    ...style,
    height: `${Math.round(deckCardHeight(pose.w) * 10) / 10}px`,
  };
}

/** 桌面那一套位置（1440 的画布） */
export const DECK_DESKTOP: DeckGeometry = {
  places: DECK_PLACES,
  enter: DECK_ENTER,
  exit: DECK_EXIT,
  tagBox: deckTagBox,
  cardStyle: deckCardStyle,
};

// ---------- 矮屏（P-02b，page-products-creators-664.html、motion.md「手机版 · 矮屏」） ----------

/** 屏高 664 那一帧里每个位置换了的几个数（转角、去色、亮度和 844 一样） */
export const DECK_PHONE_SHORT_PLACES = [
  { x: 6, y: 64, w: 90, fs: 11, stepFs: 10, edge: 7 },
  { x: 52, y: 110, w: 100, fs: 12, stepFs: 11, edge: 7 },
  { x: 40, y: 200, w: 134, fs: 13, stepFs: 11, edge: 9 },
  { x: 206, y: 66, w: 184, fs: 16, stepFs: 11, edge: 12 },
] as const;

/** 屏高 664 那一帧里进场、离开的位置和宽 */
export const DECK_PHONE_SHORT_ENTER = { x: -110, y: 90, w: 64 } as const;
export const DECK_PHONE_SHORT_EXIT = { x: 420, y: 60, w: 180 } as const;

/** 屏高 664 那一帧里位置 3 的那一行离卡片底边多远 */
export const DECK_PHONE_SHORT_WORK_TAG_BOTTOM = 64;

const shortPose = <T extends DeckPose>(
  pose: T,
  short: { x: number; y: number; w: number },
  u: number,
): T => ({
  ...pose,
  x: between(pose.x, short.x, u),
  y: between(pose.y, short.y, u),
  w: between(pose.w, short.w, u),
});

/**
 * 屏高在 u 处（src/phone/short.ts 的 shortness：844 是 0，664 是 1）手机那一套位置：
 * 四个位置、进场和离开的位置和宽、账号名和那一行的字号、离左离顶，都在 844 那一帧和 664 那一帧之间按比例取
 */
export function deckPhoneGeometry(u: number): DeckGeometry {
  const places = DECK_PHONE_PLACES.map((place, index): DeckPhonePlace => {
    const short = DECK_PHONE_SHORT_PLACES[index]!;
    return {
      ...shortPose(place, short, u),
      fs: between(place.fs, short.fs, u),
      stepFs: between(place.stepFs, short.stepFs, u),
    };
  });
  const workBottom = between(
    DECK_PHONE_WORK_TAG_BOTTOM,
    DECK_PHONE_SHORT_WORK_TAG_BOTTOM,
    u,
  );
  return {
    places,
    enter: shortPose(DECK_PHONE_ENTER, DECK_PHONE_SHORT_ENTER, u),
    exit: shortPose(DECK_PHONE_EXIT, DECK_PHONE_SHORT_EXIT, u),
    tagBox(place) {
      const { w, fs, stepFs } = places[place]!;
      const edge = between(
        DECK_PHONE_TAG_EDGES[place]!,
        DECK_PHONE_SHORT_PLACES[place]!.edge,
        u,
      );
      return {
        left: edge,
        top:
          place === DECK_WORK_PLACE
            ? Math.round(deckCardHeight(w) - workBottom)
            : edge,
        fontSize: fs,
        stepSize: stepFs,
      };
    },
    cardStyle: deckPhoneCardStyle,
  };
}

/** 手机那一套位置（390 宽，P-02；844 那一帧） */
export const DECK_PHONE: DeckGeometry = deckPhoneGeometry(0);
