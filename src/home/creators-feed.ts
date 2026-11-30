// 第 4 屏「一条流」：版式的数（静态帧 design/screens/04-creators.html）和动效的公式
// （design/motion.md「04 达人：一条流」，M-05）。静态帧和场景模块共用这一份：
// 动效走到 0.6 时，每一列正好回到这里写的位置。
// 这一屏没有小样。表格写到的照表格；没写到的（缓动曲线、句号弹多高、几样东西的先后）是实现时定的，
// 在 PR 里列出来，下面每一处都标了「实现时定的」。

/** 两侧竖屏视频（静态图）的大小，和中间那条真视频的大小。坐标都是设计稿画布上的像素 */
export const SIDE_SIZE = { width: 300, height: 533 } as const;
export const MAIN_SIZE = { width: 428, height: 760 } as const;

/** 同一列上下两条之间的空隙（静态帧里每列的间距减去视频高度） */
export const FEED_GAP = 20;

/** 信息流里别的视频竖向拉长 6%，表示还在刷（CreatorsScreen.astro 的 .frame） */
export const FEED_STRETCH = 1.06;

export interface FeedFrame {
  /** 第几列，从左往右 0 到 4；2 是中间那列 */
  column: number;
  left: number;
  top: number;
  /** src/assets/img/ 里的文件名 */
  file: string;
}

/** 两侧的四列：暗的、糊的，上下伸到画布外面。顺序就是页面上的顺序（照设计稿） */
export const SIDE_FRAMES: readonly FeedFrame[] = [
  { column: 0, left: -210, top: 80, file: 'ugc_acme.jpg' },
  { column: 0, left: -210, top: 633, file: 'ugc2_dew.jpg' },
  { column: 1, left: 150, top: -180, file: 'ugc2_halfmile.jpg' },
  { column: 1, left: 150, top: 373, file: 'ugc2_nibbl.jpg' },
  { column: 1, left: 150, top: 926, file: 'ugc2_nook.jpg' },
  { column: 3, left: 990, top: -60, file: 'ugc_field.jpg' },
  { column: 3, left: 990, top: 493, file: 'ugc_dawn.jpg' },
  { column: 4, left: 1350, top: -250, file: 'ugc_halfmile.jpg' },
  { column: 4, left: 1350, top: 303, file: 'ugc_acme.jpg' },
  { column: 4, left: 1350, top: 856, file: 'ugc2_dew.jpg' },
];

/** 中间那一列和主视频一样大：主视频上面和下面的两条 */
export const CENTER_FRAMES: readonly FeedFrame[] = [
  { column: 2, left: 506, top: -710, file: 'ugc2_halfmile.jpg' },
  { column: 2, left: 506, top: 850, file: 'ugc2_nibbl.jpg' },
];

/** 中间那条真视频，在中间那一列里。封面是 ugc_pebble.jpg */
export const MAIN_FRAME: FeedFrame = {
  column: 2,
  left: 506,
  top: 70,
  file: 'ugc_pebble.jpg',
};

/**
 * 刷过去的内容用这 9 张轮流补：就是这一屏已经用到的 9 张达人画面，不加新图（11-29 定）。
 */
export const FEED_IMAGES = [
  'ugc_acme.jpg',
  'ugc2_dew.jpg',
  'ugc2_halfmile.jpg',
  'ugc2_nibbl.jpg',
  'ugc2_nook.jpg',
  'ugc_field.jpg',
  'ugc_dawn.jpg',
  'ugc_halfmile.jpg',
  'ugc_pebble.jpg',
] as const;

/** 场景的外层有几个屏高（工单：约 4 个） */
export const CREATORS_SCENE_LENGTH = 4;

/** 表格里的几个进度点，和表格没写、实现时定的几处先后 */
export const CREATORS_TIMING = {
  /** 0 → 0.6：五列往上快刷，越来越慢，到这里每一列停在静态帧的位置 */
  feedEnd: 0.6,
  /**
   * 0.6 → 0.75：句号从上方落下，弹一次落定。
   * 哪一刻第一次落地（land）、哪一刻弹到最高（bounce）是实现时定的
   */
  period: { start: 0.6, land: 0.69, bounce: 0.72, settle: 0.75 },
  /** 过了这里中间那条从头开始播放；往回滚过这里就停下，回到封面图 */
  videoCue: 0.75,
  /** 0.75 → 1：口播贴纸先出现，账号名和垫在它下面的那层暗随后。各自的起止是实现时定的 */
  sticker: { start: 0.75, end: 0.82 },
  handle: { start: 0.79, end: 0.86 },
} as const;

/**
 * 句号落定的那一刻响一声「叮」（M-10，#38）。工单写的是「句号落在中间那条视频右下角的那一刻
 * （进度约 0.75）」，就是落定（settle）；第一次落地（land，0.69）不响。
 * 响过以后往回滚到句号第一次落地之前（离开地面），才算下一次经过。音高和音量是 sound.ts 的 DOT_CLINK。
 */
export const CREATORS_CLINK = {
  at: CREATORS_TIMING.period.settle,
  rearm: CREATORS_TIMING.period.land,
} as const;

/**
 * 0 → 0.6 这一段每一列一共走几个视频的高度（11-29 定）：中间那列约 4 个；
 * 两侧四列各在 2.5 到 3.5 之间、互不相同（具体哪列多少是实现时定的）。
 * 从左往右，2 是中间那列。
 */
export const FEED_TRAVEL = [2.75, 3.5, 4, 3.25, 2.5] as const;

/**
 * 每一列最上面那条再往上补几格，补的图从 FEED_IMAGES 的第几张接着轮（实现时定的）。
 * 错开的目的：同一列挨着的两格不重样；进度 0 时一屏里看得见的十格只有一张重复；
 * ugc_pebble（中间那条的封面）只补一次，放在最右边那列，不放进中间那列。
 */
const FILL_FROM = [5, 1, 3, 0, 8] as const;

/** 句号从多高落下：一整个画布高，进度 0.6 之前整个在画布上面，看不见（实现时定的） */
export const PERIOD_FALL = 900;
/** 落地以后弹起来多高（实现时定的。句号直径 170） */
export const PERIOD_BOUNCE = 40;

export interface FeedSlot {
  top: number;
  file: string;
}

export interface FeedColumn {
  index: number;
  left: number;
  width: number;
  height: number;
  /** 一格的高度：视频高度加空隙 */
  pitch: number;
  /** 0 → 0.6 一共往上走多少像素 */
  travel: number;
  /** 静态帧里这一列的几条（中间那列含主视频），从上往下 */
  frames: FeedSlot[];
  /** 静态帧最上面那条再往上补的几格，从近到远。只在动效里有 */
  fills: FeedSlot[];
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** 进度落在 [start, end] 的哪里，0 到 1 */
const segment = (progress: number, start: number, end: number) =>
  clamp01((progress - start) / (end - start));

/** 一格在竖向拉长以后，上下各多出来的像素 */
const overhang = (height: number) => (height * (FEED_STRETCH - 1)) / 2;

/**
 * 五列的排法。补几格是算出来的：往上补，补到进度 0（各列在最下面）时也盖满画布为止；
 * 进度 0 时还在画布上面看不见的格子，之后只会往上走，永远看不见，就不补。
 */
export function planFeed(): FeedColumn[] {
  const all = [...SIDE_FRAMES, ...CENTER_FRAMES, MAIN_FRAME];
  return FEED_TRAVEL.map((videos, index) => {
    const frames = all
      .filter((frame) => frame.column === index)
      .sort((a, b) => a.top - b.top)
      .map(({ top, file }) => ({ top, file }));
    const { width, height } =
      index === MAIN_FRAME.column ? MAIN_SIZE : SIDE_SIZE;
    const left = all.find((frame) => frame.column === index)!.left;
    const pitch = height + FEED_GAP;
    const travel = videos * height;

    const fills: FeedSlot[] = [];
    for (let top = frames[0]!.top - pitch; ; top -= pitch) {
      const bottomAtStart = top + travel + height + overhang(height);
      if (bottomAtStart <= 0) break;
      fills.push({
        top,
        file: FEED_IMAGES[
          (FILL_FROM[index]! + fills.length) % FEED_IMAGES.length
        ]!,
      });
    }
    return { index, left, width, height, pitch, travel, frames, fills };
  });
}

/**
 * 这一列在这个进度往下错开多少像素（0 就是静态帧的位置）。
 * 0 → 0.6 从 travel 回到 0，越接近 0.6 越慢：三次方的缓出，0.6 那一刻速度正好是 0（实现时定的曲线）。
 */
export function feedOffset(column: FeedColumn, progress: number): number {
  const left = 1 - segment(progress, 0, CREATORS_TIMING.feedEnd);
  return column.travel * left ** 3;
}

/**
 * 句号在这个进度往下错开多少像素（负数是在上面，0 就是静态帧的位置）。
 * 先加速落下（二次方），落地后弹起 PERIOD_BOUNCE 再落回去，只弹一次。
 */
export function periodOffset(progress: number): number {
  const { start, land, bounce, settle } = CREATORS_TIMING.period;
  if (progress <= start) return -PERIOD_FALL;
  if (progress < land) {
    const fall = segment(progress, start, land);
    return -PERIOD_FALL * (1 - fall ** 2);
  }
  // 「|| 0」：落地那一刻算出来是 -0，写成 0
  if (progress < bounce) {
    const rise = segment(progress, land, bounce);
    return -PERIOD_BOUNCE * (1 - (1 - rise) ** 2) || 0;
  }
  if (progress < settle) {
    const drop = segment(progress, bounce, settle);
    return -PERIOD_BOUNCE * (1 - drop ** 2) || 0;
  }
  return 0;
}

/** 贴纸、账号名的不透明度：在自己那一段里从 0 到 1，二次方缓出（实现时定的曲线） */
export function overlayOpacity(
  progress: number,
  range: { start: number; end: number },
): number {
  const shown = segment(progress, range.start, range.end);
  return 1 - (1 - shown) ** 2;
}

/** 中间那条这时该不该播 */
export function videoCued(progress: number): boolean {
  return progress >= CREATORS_TIMING.videoCue;
}

/** 一格往下错开 offset 像素时的 transform。两侧和中间那列的别的视频带着竖向拉长，主视频不带 */
export function feedTransform(offset: number, stretched: boolean): string {
  const move = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
  return stretched ? `${move} scaleY(${FEED_STRETCH})` : move;
}
