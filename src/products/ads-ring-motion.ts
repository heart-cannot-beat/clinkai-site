// 产品页第 2 屏（ClinkAI Ads）一圈怎么转（#56）：design/motion.md「第 2 屏 ClinkAI Ads：一圈自己转」
// 和小样 design/motion/products-prototype/ 里 ADS 那一段。这里只有数和状态，不碰页面：
// 给这一圈自己的时间（毫秒）和手的动作，算出转了几格、哪个产品亮着、亮到几成。
// 页面怎么改在 products-ads.scene.ts。
//
// 自己转：开头停 1500ms，之后每 3200ms 转一格（1100ms 转，2100ms 停）。
// 用手转：拖（每 298 画布像素一格，松手落到最近的一格，顺着手的速度最多多算一格）、
// 点旁边的产品（转到中间）、键盘上的「上一个产品」「下一个产品」。动过手以后等 5000ms 再接着自己转。
// 亮起来：停在中间的那个，后面的版本摊开（700ms），「胜出」标签变大（500ms，带一点过冲）、变实（400ms）；
// 小样里这三样是 CSS 过渡，这里按同样的时长和曲线用时间算，暂停时也停在当前这一帧。
import { cubicBezier, EASE, LIFT_EASE } from '../home/wall-renew-motion';
import { RING_PRODUCTS, ringMiddleProduct } from './ads-ring';

/** 小样里的常量 */
export const RING_TIMING = {
  /** 开头停多久（静态帧：Halfmile 在中间） */
  first: 1500,
  /** 转一格 */
  move: 1100,
  /** 停 */
  rest: 2100,
  /** 动过手以后，等多久再接着自己转 */
  idle: 5000,
  /** 松手以后落到最近的一格 */
  settle: 360,
  /** 松手时手还在动：把速度往前推这么久，最多多算一格 */
  fling: 170,
  /** 点一个产品、按上一个下一个：420ms 加每格 160ms */
  bringBase: 420,
  bringPerPlace: 160,
  /** 后面的版本摊开、收回 */
  fan: 700,
  /** 「胜出」标签变大、变回去 */
  tagScale: 500,
  /** 「胜出」标签变实、变淡 */
  tagOpacity: 400,
} as const;

/** 手每移这么多画布像素（先除掉画布的缩放）转一格 */
export const RING_DRAG_STEP = 298;
/** 按下以后移动不到这么多像素不算拖 */
export const RING_DRAG_THRESHOLD = 8;

/** 三次方的缓入缓出（小样里的 inOut） */
export const inOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
/** 先快后慢（小样里的 outCubic，松手落位用） */
export const outCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
/** 小样 .pill 的 transform：cubic-bezier(.2,1.5,.4,1)，会冲过头一点再回来 */
export const TAG_POP_EASE = cubicBezier(0.2, 1.5, 0.4, 1);
/** 小样 .bw 的 transform：cubic-bezier(.2,.8,.2,1)，先快后慢 */
export const FAN_EASE = LIFT_EASE;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** 一样东西从一个值过渡到另一个值，中途换方向时从当时的值接着走（和 CSS 过渡一样） */
class Transition {
  private from: number;
  private to: number;
  private at = -Infinity;

  constructor(
    value: number,
    private readonly duration: number,
    private readonly ease: (t: number) => number,
  ) {
    this.from = value;
    this.to = value;
  }

  value(now: number): number {
    const k = clamp((now - this.at) / this.duration, 0, 1);
    return this.from + (this.to - this.from) * this.ease(k);
  }

  set(target: number, now: number): void {
    if (target === this.to) return;
    this.from = this.value(now);
    this.to = target;
    this.at = now;
  }

  /** 还在过渡中 */
  moving(now: number): boolean {
    return now - this.at < this.duration;
  }

  /** 过渡什么时候走完 */
  get end(): number {
    return this.at + this.duration;
  }
}

/** 一个产品亮到几成 */
export interface RingLight {
  /** 后面的版本摊开多少：0 到 1 */
  fan: number;
  /** 「胜出」标签变大到几成：0 到 1，会冲过头一点 */
  tagScale: number;
  /** 「胜出」标签变实到几成：0 到 1 */
  tagOpacity: number;
}

class ProductLight {
  readonly fan: Transition;
  readonly tagScale: Transition;
  readonly tagOpacity: Transition;

  constructor(lit: boolean) {
    const level = lit ? 1 : 0;
    this.fan = new Transition(level, RING_TIMING.fan, FAN_EASE);
    this.tagScale = new Transition(level, RING_TIMING.tagScale, TAG_POP_EASE);
    this.tagOpacity = new Transition(level, RING_TIMING.tagOpacity, EASE);
  }

  set(lit: boolean, now: number) {
    const level = lit ? 1 : 0;
    this.fan.set(level, now);
    this.tagScale.set(level, now);
    this.tagOpacity.set(level, now);
  }

  at(now: number): RingLight {
    return {
      fan: this.fan.value(now),
      tagScale: this.tagScale.value(now),
      tagOpacity: this.tagOpacity.value(now),
    };
  }

  moving(now: number) {
    return (
      this.fan.moving(now) ||
      this.tagScale.moving(now) ||
      this.tagOpacity.moving(now)
    );
  }

  get end() {
    return Math.max(this.fan.end, this.tagScale.end, this.tagOpacity.end);
  }
}

interface Turn {
  from: number;
  to: number;
  start: number;
  duration: number;
  ease: (t: number) => number;
}

/**
 * 一圈的状态。时间（now）由调用的一方给：自己转按这一屏的钟，暂停时用手转按另外推的时间。
 * 同一时刻只有一段转动：自己转的一格、松手落位、点了以后转到中间，新的一段从当前位置接着转。
 */
export class RingTurner {
  /** 一圈转了几格：转的时候是小数。转一格是整圈往左挪一个位置 */
  turned = 0;
  /** 手正按着拖 */
  dragging = false;

  private turn: Turn | null = null;
  private nextAuto: number = RING_TIMING.first;
  private dragStart = 0;
  private litProduct: number | null;
  private readonly lights: ProductLight[];

  constructor() {
    // 静态帧：Halfmile 在中间，已经亮着
    this.litProduct = ringMiddleProduct(0);
    this.lights = RING_PRODUCTS.map(
      (_, index) => new ProductLight(index === this.litProduct),
    );
  }

  /** 亮着的产品，没有是 null（转的时候、手在拖的时候没有哪个是亮的） */
  get lit(): number | null {
    return this.litProduct;
  }

  /** 正在转（自己转的一格、松手落位、转到中间） */
  get turning(): boolean {
    return this.turn !== null;
  }

  /** 现在这一段转动转到哪一格；没在转是 null */
  get target(): number | null {
    return this.turn?.to ?? null;
  }

  /** 下一次自己转在什么时候 */
  get nextAutoAt(): number {
    return this.nextAuto;
  }

  light(index: number, now: number): RingLight {
    return this.lights[index]!.at(now);
  }

  /** 有东西还在动（转、拖、亮起来或收回去的过渡）：要接着画 */
  busy(now: number): boolean {
    return (
      this.dragging ||
      this.turn !== null ||
      this.lights.some((light) => light.moving(now))
    );
  }

  /** 现在这一段转动和亮起来的过渡什么时候都走完 */
  settledAt(now: number): number {
    const turnEnd = this.turn ? this.turn.start + this.turn.duration : now;
    return Math.max(
      turnEnd + RING_TIMING.fan,
      ...this.lights.map((light) => light.end),
    );
  }

  /**
   * 往前走到 now。auto 是 false 时不自己转（按了暂停）：用手转照常。
   */
  update(now: number, auto: boolean): void {
    if (this.dragging) return;
    if (!this.turn && auto && now >= this.nextAuto) {
      // 从排好的那一刻算起，不从这一帧算：每一格的起点不随帧率漂，同一个时刻画出来一样。
      // 落后太多（不该发生，比如时间被推了一大截）就从现在算
      const start =
        now - this.nextAuto < RING_TIMING.move ? this.nextAuto : now;
      this.go(Math.round(this.turned) + 1, RING_TIMING.move, inOutCubic, start);
      this.nextAuto = start + RING_TIMING.move + RING_TIMING.rest;
    }
    if (this.turn) {
      const { from, to, start, duration, ease } = this.turn;
      const k = clamp((now - start) / duration, 0, 1);
      this.turned = from + (to - from) * ease(k);
      if (k >= 1) {
        this.turned = to;
        this.turn = null;
        // 亮起来从落定的那一刻算起
        this.setLit(ringMiddleProduct(to), start + duration);
      }
    }
  }

  /** 手开始拖：自己转停下，正在转的那一段也停在当前位置 */
  startDrag(now: number): void {
    this.dragging = true;
    this.turn = null;
    this.dragStart = this.turned;
    this.setLit(null, now);
  }

  /** 拖：手从按下的地方横着移了 places 格（往右是正：一圈跟着手往右，转的格数变少） */
  dragBy(places: number): void {
    if (!this.dragging) return;
    this.turned = this.dragStart - places;
  }

  /**
   * 松手：落到最近的一格。flingPlaces 是「松手时的速度往前推 170ms」能多走几格（往右是正），最多一格
   */
  endDrag(flingPlaces: number, now: number): void {
    if (!this.dragging) return;
    this.dragging = false;
    const target = Math.round(this.turned - clamp(flingPlaces, -1, 1));
    this.go(target, RING_TIMING.settle, outCubic, now);
    this.nextAuto = now + RING_TIMING.settle + RING_TIMING.idle;
  }

  /**
   * 点了第 index 个产品：转到中间，走近的那一边。已经在中间的不动；
   * 正在转的时候点不算（照小样）。返回转了没有
   */
  bringToMiddle(index: number, now: number): boolean {
    if (this.dragging || this.turn) return false;
    const count = RING_PRODUCTS.length;
    let places =
      ((((index - Math.round(this.turned)) % count) + count) % count) - 3;
    if (places > 3) places -= count;
    if (places < -3) places += count;
    if (places === 0) return false;
    this.bringBy(Math.round(this.turned), places, now);
    return true;
  }

  /**
   * 键盘上的「上一个产品」（-1）「下一个产品」（+1）：转一格。
   * 正在转的时候接着那一段的终点再转一格，连按几下转几格
   */
  step(direction: 1 | -1, now: number): void {
    if (this.dragging) return;
    const from = this.turn ? this.turn.to : Math.round(this.turned);
    this.bringBy(from, direction, now);
  }

  private bringBy(from: number, places: number, now: number) {
    const duration =
      RING_TIMING.bringBase + RING_TIMING.bringPerPlace * Math.abs(places);
    this.go(from + places, duration, inOutCubic, now);
    this.nextAuto = now + duration + RING_TIMING.idle;
  }

  private go(
    to: number,
    duration: number,
    ease: (t: number) => number,
    now: number,
  ) {
    this.turn = { from: this.turned, to, start: now, duration, ease };
    this.setLit(null, now);
  }

  private setLit(index: number | null, now: number) {
    this.litProduct = index;
    this.lights.forEach((light, i) => light.set(i === index, now));
  }
}
