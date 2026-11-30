import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import prototypeHtml from '../../design/motion/wall-prototype/index.html?raw';
import designWall from '../../design/wall/tiles.json';
import {
  FLIGHT_DURATION,
  flightTransform,
  keyVisualStartTransform,
  keyVisualTransform,
  planWallMotion,
  wallFrame,
  type WallMotionTile,
} from './wall-motion';

// 第 2 屏的动法（M-03）：公式照小样 design/motion/wall-prototype/index.html。
// 小样的脚本原样拿来，在假浏览器里跑一遍，逐个进度、逐张小图和这里算出来的比。

const TILES: WallMotionTile[] = designWall.tiles.map((tile) => ({
  left: tile.left,
  top: tile.top,
  width: tile.width,
  height: tile.height,
  ratio: tile.ratio,
  language: tile.language,
  keyVisual: tile.keyVisual,
}));

const plan = planWallMotion(TILES);

/** 外层 520vh、窗口 900 高：能滚的距离是 4.2 个屏高 */
const VIEWPORT = 900;
const TRACK = 5.2 * VIEWPORT;

/** 在假浏览器里跑小样的脚本。at(p) 把页面滚到进度 p，小样自己的 render 把画面改好 */
function runPrototype() {
  const window = new Window({ width: 1440, height: VIEWPORT });
  const document = window.document;
  const body = prototypeHtml.slice(
    prototypeHtml.indexOf('<body>') + '<body>'.length,
    prototypeHtml.indexOf('<script>'),
  );
  const script = prototypeHtml.slice(
    prototypeHtml.indexOf('<script>') + '<script>'.length,
    prototypeHtml.lastIndexOf('</script>'),
  );
  document.body.innerHTML = body;
  const track = document.getElementById('track')!;
  Object.defineProperty(track, 'offsetTop', { get: () => 0 });
  Object.defineProperty(track, 'offsetHeight', { get: () => TRACK });

  let scrollY = 0;
  const onScroll: (() => void)[] = [];
  const scope = {
    document,
    matchMedia: () => ({ matches: false }),
    innerWidth: 1440,
    innerHeight: VIEWPORT,
    get scrollY() {
      return scrollY;
    },
    scrollTo() {},
    requestAnimationFrame(callback: () => void) {
      callback();
      return 1;
    },
    cancelAnimationFrame() {},
    addEventListener(type: string, listener: () => void) {
      if (type === 'scroll') onScroll.push(listener);
    },
  };
  // 小样的脚本是给浏览器写的，读的是全局的 document、scrollY 这些：用 with 把它们换成假的
  new Function('scope', `with (scope) {\n${script}\n}`)(scope);

  const text = (id: string) => document.getElementById(id)!.textContent;
  return {
    tiles: [...document.querySelectorAll('.t')] as unknown as HTMLElement[],
    at(progress: number) {
      scrollY = progress * (TRACK - VIEWPORT);
      for (const listener of onScroll) listener();
    },
    counter: () => ({ n: text('n'), nl: text('nl'), ns: text('ns') }),
  };
}

/** 变换里的数，按顺序（函数名里的 3d 不算） */
const numbers = (transform: string) =>
  (transform.match(/(?<=[(,\s])-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);

/** 小样的一张小图：看得见吗、透明度、变换里的数、模糊 */
function prototypeTile(element: HTMLElement) {
  const { style } = element;
  const transform = style.transform;
  return {
    hidden: style.visibility === 'hidden',
    opacity: style.opacity === '' ? 1 : Number(style.opacity),
    // 小样落定时写 none，母版落定时写 translate3d(0px,0px,0) scale(1)：都当「不变」
    transform:
      transform === '' || transform === 'none'
        ? []
        : numbers(transform).join(',') === '0,0,0,1'
          ? []
          : numbers(transform),
    blur: Number(/blur\(([\d.]+)px\)/.exec(style.filter)?.[1] ?? 0),
  };
}

/** 这里算出来的同一张小图 */
function siteTile(progress: number, index: number) {
  const frame = wallFrame(plan, progress);
  if (index === plan.keyVisual) {
    return {
      hidden: false,
      opacity: 1,
      transform: frame.keyVisual
        ? numbers(keyVisualTransform(frame.keyVisual))
        : [],
      blur: 0,
    };
  }
  const pose = frame.flights[plan.flights.findIndex((f) => f.tile === index)]!;
  if (pose.state === 'hidden') {
    return { hidden: true, opacity: 1, transform: [], blur: 0 };
  }
  if (pose.state === 'settled') {
    return { hidden: false, opacity: 1, transform: [], blur: 0 };
  }
  return {
    hidden: false,
    opacity: pose.opacity,
    transform: numbers(flightTransform(pose)),
    blur: Number(pose.blur.toFixed(1)),
  };
}

const SAMPLES = Array.from({ length: 41 }, (_, k) => k / 40);

describe('第 2 屏的动法和小样一致', () => {
  const prototype = runPrototype();

  it('小样里的小图和 tiles.json 是同一套、同一个顺序（序号决定怎么飞）', () => {
    expect(prototype.tiles).toHaveLength(TILES.length);
    prototype.tiles.forEach((element, index) => {
      const tile = TILES[index]!;
      expect(
        [
          element.dataset.x,
          element.dataset.y,
          element.dataset.w,
          element.dataset.h,
          element.dataset.r,
          element.dataset.l || null,
          element.classList.contains('m'),
        ],
        `第 ${index} 张`,
      ).toEqual([
        String(tile.left),
        String(tile.top),
        String(tile.width),
        String(tile.height),
        tile.ratio,
        tile.language,
        tile.keyVisual,
      ]);
    });
  });

  it.each(SAMPLES)(
    '进度 %s：每张小图的位置、倾斜、透明度、模糊都对得上',
    (p) => {
      prototype.at(p);
      prototype.tiles.forEach((element, index) => {
        const expected = prototypeTile(element);
        const actual = siteTile(p, index);
        const where = `进度 ${p}，第 ${index} 张`;

        expect(actual.hidden, where).toBe(expected.hidden);
        if (expected.hidden) return;
        expect(actual.opacity, where).toBeCloseTo(expected.opacity, 3);
        expect(actual.blur, where).toBeCloseTo(expected.blur, 1);
        expect(actual.transform, where).toHaveLength(expected.transform.length);
        actual.transform.forEach((value, k) => {
          expect(value, `${where}，变换的第 ${k} 个数`).toBeCloseTo(
            expected.transform[k]!,
            2,
          );
        });
      });
    },
  );

  it.each(SAMPLES)('进度 %s：计数块的三个数对得上', (p) => {
    prototype.at(p);
    const frame = wallFrame(plan, p);

    expect({
      n: String(frame.versions),
      nl: String(frame.languages),
      ns: String(frame.sizes),
    }).toEqual(prototype.counter());
  });
});

describe('第 2 屏的动法', () => {
  it('每次播放都一样：同样的小图，同样的安排', () => {
    expect(planWallMotion(TILES)).toEqual(plan);
  });

  it('进度 0：只有母版，在屏幕正中，比墙里大 24%；计数 1、1 种语言、1 种尺寸', () => {
    const frame = wallFrame(plan, 0);
    const mother = TILES[plan.keyVisual]!;

    expect(frame.flights.every((pose) => pose.state === 'hidden')).toBe(true);
    expect(frame.keyVisual).toEqual({
      x: 720 - (mother.left + mother.width / 2),
      y: 450 - (mother.top + mother.height / 2),
      scale: 1.24,
    });
    expect([frame.versions, frame.languages, frame.sizes]).toEqual([1, 1, 1]);
    expect(keyVisualStartTransform(plan)).toBe(
      'translate3d(36px, 30px, 0) scale(1.24)',
    );
  });

  it('0.24 以后母版落在墙里的位置', () => {
    expect(wallFrame(plan, 0.2).keyVisual).not.toBeNull();
    expect(wallFrame(plan, 0.24).keyVisual).toBeNull();
  });

  it('近的先走、远的后走：第一张 0.10 出发，最后一张 0.62 出发、0.92 落定', () => {
    const starts = plan.flights.map((flight) => flight.start);

    expect(plan.flights).toHaveLength(39);
    expect(starts[0]).toBeCloseTo(0.1);
    expect(starts.at(-1)! + FLIGHT_DURATION).toBeCloseTo(0.92);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
  });

  it('朝镜头荡多远只有四档：不荡、90、240、520', () => {
    const peaks = new Set(plan.flights.map((flight) => flight.peak));

    expect([...peaks].sort((a, b) => a - b)).toEqual([0, 90, 240, 520]);
  });

  it.each([0.92, 0.96, 1])(
    '进度 %s：所有小图落定，没有残留的倾斜和模糊；计数 40、7、4，从 tiles.json 里数',
    (p) => {
      const frame = wallFrame(plan, p);
      const languages = new Set(
        TILES.flatMap((tile) => (tile.language ? [tile.language] : [])),
      );
      const sizes = new Set(TILES.map((tile) => tile.ratio));

      expect(frame.keyVisual).toBeNull();
      expect(frame.flights.every((pose) => pose.state === 'settled')).toBe(
        true,
      );
      expect([frame.versions, frame.languages, frame.sizes]).toEqual([
        TILES.length,
        languages.size,
        sizes.size,
      ]);
      expect([frame.versions, frame.languages, frame.sizes]).toEqual([
        40, 7, 4,
      ]);
    },
  );

  it('计数一路只增不减，一张一张加', () => {
    let last = wallFrame(plan, 0).versions;
    for (let k = 1; k <= 1000; k++) {
      const { versions } = wallFrame(plan, k / 1000);
      expect(versions - last).toBeGreaterThanOrEqual(0);
      expect(versions - last).toBeLessThanOrEqual(1);
      last = versions;
    }
  });

  it('模糊最多 12px，落到墙面的那一下已经不糊', () => {
    for (let k = 0; k <= 1000; k++) {
      for (const pose of wallFrame(plan, k / 1000).flights) {
        if (pose.state !== 'flying') continue;
        expect(pose.blur).toBeLessThanOrEqual(12);
        if (pose.blur > 0) expect(pose.blur).toBeGreaterThan(0.4);
      }
    }
  });

  it('只有一张母版：没有或者多了都报错', () => {
    expect(() =>
      planWallMotion(TILES.map((tile) => ({ ...tile, keyVisual: false }))),
    ).toThrow('母版');
    expect(() =>
      planWallMotion(TILES.map((tile) => ({ ...tile, keyVisual: true }))),
    ).toThrow('母版');
  });
});
