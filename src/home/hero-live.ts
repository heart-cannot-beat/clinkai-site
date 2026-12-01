// 首屏板上一直在动的东西（#62），照小样 design/motion/hero-prototype/ 的「living plates」那一段：
// 品牌、广告、达人、内容四块板每 2 秒换一次。策略板的写字、结论板的折线和柱子、扫光是纯 CSS 动画（HeroScreen.astro）。
// 时间由 hero-stage.ts 给：只在这一屏露在视口里、页面看得见时才走，同一个时刻画出来一样。
// 元素是 hero-stage.ts 从 <template data-hero-live> 放进板里的；这里只改它们和静态帧里的几样东西，
// 改过的行内样式由 hero-stage.ts 记着、拆下来时还原，板上的字由这里还原。
import { HERO_BRANDS, HERO_CREATORS } from '../data/hero';
import { MOTION, PLANE } from './hero-motion';

export interface LivePlates {
  /** 画到第 seconds 秒（板上的东西自己的时间） */
  frame(seconds: number): void;
  /** 拆下来：把板上的字改回静态帧 */
  destroy(): void;
}

type StyleOf = (element: HTMLElement) => CSSStyleDeclaration;

function need<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`首屏的板上没有 ${selector}`);
  return found;
}

/** 轮流出现的图：静态帧里那张在前，后面是动效版放进来的几张 */
function cycleImages(slab: HTMLElement): HTMLElement[] {
  return [
    need<HTMLElement>(slab, 'img.slab-image'),
    ...slab.querySelectorAll<HTMLElement>('img[data-hero-cycle]'),
  ];
}

/** 内容板四宫格的四个位置（相对每张小图自己的大小）：左上、右上、左下、右下 */
const GUTTER = `calc(100% + ${Math.round(8 * PLANE * 1000) / 1000}px)`;
const SLOTS: readonly (readonly [string, string])[] = [
  ['0px', '0px'],
  [GUTTER, '0px'],
  ['0px', GUTTER],
  [GUTTER, GUTTER],
];

/** 第 tick 次换的时候，第 index 张小图在哪个位置 */
export function tileSlot(index: number, tick: number): number {
  return (index + tick) % SLOTS.length;
}

/** 第 seconds 秒是第几次换（0 是一开始） */
export function liveTick(seconds: number): number {
  return Math.floor(seconds / MOTION.live.tick);
}

export function mountLivePlates(
  slabs: HTMLElement[],
  styleOf: StyleOf,
): LivePlates {
  const [, brandSlab, adSlab, creatorSlab, contentSlab] = slabs;
  if (!brandSlab || !adSlab || !creatorSlab || !contentSlab) {
    throw new Error('首屏应该有 6 块板');
  }

  const brand = need<HTMLElement>(brandSlab, '[data-hero-brand]');
  const brandText = brand.textContent;
  const ads = cycleImages(adSlab);
  const frames = cycleImages(creatorSlab);
  const avatars = [
    ...creatorSlab.querySelectorAll<HTMLElement>('img[data-hero-avatar]'),
  ];
  const handle = need<HTMLElement>(creatorSlab, '[data-hero-handle]');
  const story = [
    ...creatorSlab.querySelectorAll<HTMLElement>('[data-hero-story] b'),
  ];
  const tiles = [
    ...contentSlab.querySelectorAll<HTMLElement>('img[data-hero-tile]'),
  ];
  const creators = HERO_CREATORS.length;
  if (
    frames.length !== creators ||
    avatars.length !== creators ||
    story.length !== creators ||
    tiles.length !== SLOTS.length
  ) {
    throw new Error('首屏达人板或内容板上的东西数目不对');
  }

  const show = (images: HTMLElement[], on: number) =>
    images.forEach((image, index) => {
      styleOf(image).opacity = index === on ? '1' : '0';
    });

  const setBrand = (index: number) => {
    const next = HERO_BRANDS[index % HERO_BRANDS.length]!;
    brand.textContent = next.name;
    styleOf(brandSlab).backgroundColor = next.color;
    styleOf(brand).opacity = '1';
  };

  let shown: number | undefined;
  /** 品牌名淡出以后，到这个时刻换字、换底色、再淡入 */
  let brandSwap: { at: number; index: number } | undefined;

  function change(tick: number, seconds: number) {
    // 品牌：一开始直接摆好；以后先淡出，0.3 秒后再换（小样的 setTimeout）
    if (tick === 0) {
      brandSwap = undefined;
      setBrand(0);
    } else {
      styleOf(brand).opacity = '0';
      brandSwap = { at: seconds + MOTION.live.brandSwap, index: tick };
    }
    show(ads, tick % ads.length);
    const creator = tick % creators;
    show(frames, creator);
    show(avatars, creator);
    handle.textContent = HERO_CREATORS[creator]!.handle;
    tiles.forEach((tile, index) => {
      const [x, y] = SLOTS[tileSlot(index, tick)]!;
      styleOf(tile).transform = `translate(${x}, ${y})`;
    });
  }

  function frame(seconds: number) {
    const tick = liveTick(seconds);
    if (tick !== shown) {
      // 往回拨（重新挂上去以后）时从这一次的开头算
      change(tick, tick * MOTION.live.tick);
      shown = tick;
    }
    if (brandSwap && seconds >= brandSwap.at) {
      setBrand(brandSwap.index);
      brandSwap = undefined;
    }
    // 快拍的进度条：前面的满，当前这一段跟着时间走，后面的空
    const creator = tick % creators;
    const run = (seconds - tick * MOTION.live.tick) / MOTION.live.tick;
    story.forEach((bar, index) => {
      const fill = index < creator ? 1 : index === creator ? run : 0;
      styleOf(bar).transform = `scaleX(${Math.round(fill * 1000) / 1000})`;
    });
  }

  return {
    frame,
    destroy() {
      brand.textContent = brandText;
    },
  };
}
