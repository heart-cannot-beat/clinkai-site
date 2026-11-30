import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import prototypeHtml from '../../design/motion/creators-prototype/index.html?raw';
import {
  BRAND,
  CREATOR_MOTION,
  CREATORS,
  LINK_STYLES,
  MINOR_STAR_ORBITS,
  MINOR_STARS,
  ORBIT_DRAW,
  ORBIT_SPEED,
  ORBITS,
  SKY_STARS,
  SKY_TWINKLE,
  STAR_MAP_SCENE_LENGTH,
  STATUS_LABELS,
} from './star-map';
import {
  labelSide,
  POINTER_AT_REST,
  SETTLED_FRAME,
  starMapFrame,
  type StarMapFrame,
} from './star-map-motion';

// 产品页第 3 屏星图的动法（M-09）：常量和公式照小样 design/motion/creators-prototype/index.html。
// 小样的脚本原样拿来，在假浏览器里跑一遍，逐个进度、逐样东西和这里算出来的比；
// 再查进度 1 时算出来的就是静态帧（star-map.ts 里照抄设计稿的那些数）。

const script = prototypeHtml.slice(
  prototypeHtml.indexOf('<script>') + '<script>'.length,
  prototypeHtml.lastIndexOf('</script>'),
);

/** 小样脚本里的一个常量 */
function prototypeConstant(name: string): unknown {
  // 有的单独一行（const DRAW=[...];），有的和别的写在一起（const CX=720,CY=574,RX=[...],TILT0=-8）
  const match =
    new RegExp(`const ${name}=([^;]+);`).exec(script) ??
    new RegExp(`[,\\s]${name}=(\\[[^\\]]*\\])`).exec(script);
  if (!match) throw new Error(`小样里没有 ${name}`);
  return JSON.parse(match[1]!);
}

const frameAt = (progress: number, time = 0, ambient = 1): StarMapFrame =>
  starMapFrame({ progress, time, pointer: POINTER_AT_REST, ambient });

const numbers = (value: string | null | undefined): number[] =>
  (value?.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);

describe('常量照抄小样', () => {
  it('外层 4.6 个屏高（小样的 .track 是 460vh）', () => {
    expect(prototypeHtml).toMatch(/\.track\{[^}]*height:460vh/);
    expect(STAR_MAP_SCENE_LENGTH).toBe(4.6);
  });

  it('轨道什么时候画（DRAW）、小星的转速（SPEED）', () => {
    expect(ORBIT_DRAW).toEqual(prototypeConstant('DRAW'));
    expect(ORBIT_SPEED).toEqual(prototypeConstant('SPEED'));
    expect(ORBITS.map((orbit) => orbit.radius)).toEqual(
      prototypeConstant('RX'),
    );
  });

  it('没写名字的小星在哪一圈、什么角度（OTHERS），和静态帧的小星一一对应', () => {
    expect(MINOR_STAR_ORBITS).toEqual(prototypeConstant('OTHERS'));
    expect(MINOR_STAR_ORBITS).toHaveLength(MINOR_STARS.length);
    // 最外圈的是空心的
    MINOR_STAR_ORBITS.forEach(([orbit], index) => {
      expect(MINOR_STARS[index]!.hollow, `第 ${index} 颗`).toBe(orbit === 1);
    });
  });

  it('四位达人什么时候出现、每一圈停在哪、什么时候往里走（CR）', () => {
    const cr = prototypeConstant('CR') as {
      h: string;
      side: 'r' | 'l';
      t0: number;
      way: number[][];
      mv: number[][];
    }[];

    expect(cr.map((creator) => creator.h)).toEqual(
      CREATORS.map((creator) => creator.handle),
    );
    cr.forEach((creator, index) => {
      const motion = CREATOR_MOTION[index]!;
      expect(motion.appear, creator.h).toBe(creator.t0);
      expect(motion.stops, creator.h).toEqual(creator.way);
      expect(motion.moves, creator.h).toEqual(creator.mv);
      expect(motion.moves, creator.h).toHaveLength(motion.stops.length - 1);
      expect(labelSide(index), creator.h).toBe(
        creator.side === 'r' ? 'right' : 'left',
      );
      // 小样头像用的是同一张图
      expect(prototypeHtml).toContain(`assets/img/${CREATORS[index]!.avatar}`);
    });
  });

  it('motion.md 表格里写的出现时刻和走几次', () => {
    const appear = Object.fromEntries(
      CREATORS.map((creator, index) => [
        creator.handle,
        CREATOR_MOTION[index]!.appear,
      ]),
    );
    expect(appear).toEqual({
      '@trailvolt': 0.12,
      '@slowmornings.co': 0.14,
      '@kenji.runs': 0.17,
      '@noor.on.the.go': 0.2,
    });
    expect(CREATOR_MOTION.map((motion) => motion.moves.length)).toEqual([
      3, 2, 1, 0,
    ]);
  });

  it('在闪的星空小点和小样里带 .tw 的那些一一对应：位置、明暗、周期、起点', () => {
    const window = new Window();
    window.document.body.innerHTML = prototypeHtml.slice(
      prototypeHtml.indexOf('<svg id="sky"'),
      prototypeHtml.indexOf('<svg id="sys"'),
    );
    const twinkling = [
      ...window.document.querySelectorAll('#sky circle.tw'),
    ].map((circle) => {
      const style = circle.getAttribute('style') ?? '';
      // 小样里有写成 -0.0s 的，+ 0 把 -0 变成 0
      const value = (name: string) =>
        Number(new RegExp(`--${name}:(-?[\\d.]+)`).exec(style)![1]) + 0;
      return {
        x: Number(circle.getAttribute('cx')),
        y: Number(circle.getAttribute('cy')),
        alpha: value('o'),
        period: value('d'),
        delay: value('l'),
      };
    });

    expect(twinkling).toHaveLength(75);
    expect(SKY_TWINKLE).toHaveLength(twinkling.length);
    for (const [index, period, delay] of SKY_TWINKLE) {
      const [x, y, , alpha] = SKY_STARS[index]!;
      const match = twinkling.find(
        (star) => Math.abs(star.x - x) < 0.05 && Math.abs(star.y - y) < 0.05,
      );
      expect(match, `第 ${index} 颗`).toEqual({ x, y, alpha, period, delay });
    }
    // 周期 2.4 到 6.4 秒（motion.md）
    for (const [, period] of SKY_TWINKLE) {
      expect(period).toBeGreaterThanOrEqual(2.4);
      expect(period).toBeLessThanOrEqual(6.4);
    }
  });

  it('星空分远近两层：远的是最小的点，近的是连线和大一点的点', () => {
    const window = new Window();
    window.document.body.innerHTML = prototypeHtml.slice(
      prototypeHtml.indexOf('<svg id="sky"'),
      prototypeHtml.indexOf('<svg id="sys"'),
    );
    const radii = (selector: string) =>
      [...window.document.querySelectorAll(selector)].map((circle) =>
        Number(circle.getAttribute('r')),
      );

    expect(new Set(radii('#sfar circle'))).toEqual(new Set([0.8]));
    expect(Math.min(...radii('#snear circle'))).toBeGreaterThan(0.8);
    expect(window.document.querySelectorAll('#sfar path')).toHaveLength(0);
    expect(window.document.querySelectorAll('#snear path')).toHaveLength(10);
  });
});

describe('进度 1、时间 0、鼠标不动：就是静态帧', () => {
  const frame = SETTLED_FRAME;

  it('四圈轨道都画完，名字都亮着，在静态帧的位置', () => {
    frame.orbits.forEach((orbit, index) => {
      expect(orbit.drawn).toBe(1);
      expect(orbit.ry).toBeCloseTo(ORBITS[index]!.radius * 0.4, 6);
    });
    frame.names.forEach((name, index) => {
      const { label } = ORBITS[index]!;
      expect(name.opacity).toBe(1);
      expect(Math.abs(1440 - name.right - label.right)).toBeLessThan(0.5);
      expect(Math.abs(name.top - label.top)).toBeLessThan(0.5);
    });
  });

  it('星空原大、全亮、不偏；右下角那句全亮；品牌圆点原大', () => {
    expect(frame.sky).toEqual({
      scale: 1,
      opacity: 1,
      far: [-0, 0],
      near: [-0, 0],
    });
    expect(frame.hint).toBe(1);
    expect(frame.brandRadius).toBe(BRAND.r);
  });

  it('没写名字的小星：位置、大小、明暗、连线都和静态帧一样', () => {
    frame.minorStars.forEach((star, index) => {
      const still = MINOR_STARS[index]!;
      const at = `第 ${index} 颗`;
      expect(star.hidden, at).toBe(false);
      expect(Math.abs(star.x - still.x), at).toBeLessThan(0.06);
      expect(Math.abs(star.y - still.y), at).toBeLessThan(0.06);
      expect(Math.abs(star.r - still.r), at).toBeLessThan(0.06);
      expect(Math.abs(star.alpha - still.alpha), at).toBeLessThan(0.006);
      expect(Math.abs(star.lineAlpha - still.line), at).toBeLessThan(0.006);
      expect(star.lineEnd[0], at).toBeCloseTo(star.x, 9);
      expect(star.lineEnd[1], at).toBeCloseTo(star.y, 9);
    });
  });

  it('四位达人：位置、头像大小、账号名字号、文字的位置、状态、线型都和静态帧一样', () => {
    frame.creators.forEach((creator, index) => {
      const still = CREATORS[index]!;
      const at = still.handle;
      expect(creator.hidden, at).toBe(false);
      expect(Math.abs(creator.x - still.x), at).toBeLessThan(0.06);
      expect(Math.abs(creator.y - still.y), at).toBeLessThan(0.06);
      expect(creator.pop, at).toBe(1);
      expect(Math.round(creator.diameter), at).toBe(still.avatarBox.size);
      // 头像的圆心
      const box = still.avatarBox;
      expect(Math.abs(box.left + box.size / 2 - creator.x), at).toBeLessThan(
        0.6,
      );
      expect(Math.abs(box.top + box.size / 2 - creator.y), at).toBeLessThan(
        0.6,
      );
      expect(Math.round(creator.handleSize), at).toBe(still.handleSize);
      // 账号名那一块挨着头像的那一边
      const edge =
        still.text.left !== undefined
          ? still.text.left
          : 1440 - still.text.right!;
      expect(Math.abs(creator.labelAnchor[0] - edge), at).toBeLessThan(0.6);
      expect(creator.labelOpacity, at).toBe(1);
      expect(creator.status, at).toBe(still.status);
      expect(STATUS_LABELS[creator.status], at).toBe(still.statusLabel);
      expect(creator.linkEnd[0], at).toBeCloseTo(creator.x, 9);
      expect(creator.linkEnd[1], at).toBeCloseTo(creator.y, 9);
      expect(creator.halo.opacity, at).toBe(0);
    });
  });

  it('状态的文字照抄 design/copy.md', () => {
    expect(STATUS_LABELS).toEqual({
      ok: '已确认',
      wait: '待确认',
      unknown: '未知',
    });
    expect(Object.keys(LINK_STYLES).sort()).toEqual(
      Object.keys(STATUS_LABELS).sort(),
    );
  });
});

describe('motion.md 的表格', () => {
  it('进度 0：只有品牌圆点和星空，星空暗一半、缩到 0.9', () => {
    const frame = frameAt(0);

    expect(frame.sky.opacity).toBe(0.5);
    expect(frame.sky.scale).toBe(0.9);
    expect(frame.orbits.map((orbit) => orbit.drawn)).toEqual([0, 0, 0, 0]);
    expect(frame.names.map((name) => name.opacity)).toEqual([0, 0, 0, 0]);
    expect(frame.minorStars.every((star) => star.hidden)).toBe(true);
    expect(frame.creators.every((creator) => creator.hidden)).toBe(true);
    expect(frame.hint).toBe(0);
    expect(frame.brandRadius).toBe(BRAND.r);
  });

  it('0 → 0.22：星空推近到原大、变亮', () => {
    expect(frameAt(0.11).sky.scale).toBeGreaterThan(0.9);
    expect(frameAt(0.11).sky.scale).toBeLessThan(1);
    expect(frameAt(0.22).sky).toMatchObject({ scale: 1, opacity: 1 });
  });

  it('四圈轨道从外到里依次画出来，每圈用 0.16，后一圈晚 0.08；画过一半时名字淡入', () => {
    ORBIT_DRAW.forEach(([start, end], index) => {
      expect(end - start).toBeCloseTo(0.16, 9);
      expect(start).toBeCloseTo(0.06 + 0.08 * index, 9);
      expect(frameAt(start).orbits[index]!.drawn).toBe(0);
      expect(frameAt(end).orbits[index]!.drawn).toBe(1);
      expect(frameAt(start + 0.08 - 0.001).names[index]!.opacity).toBe(0);
      expect(
        frameAt(start + 0.08 + 0.01).names[index]!.opacity,
      ).toBeGreaterThan(0);
    });
  });

  it('四位达人依次出现在最外圈：头像弹出来，线从品牌伸过去，都是点线、状态「未知」', () => {
    CREATOR_MOTION.forEach((motion, index) => {
      const before = frameAt(motion.appear).creators[index]!;
      const during = frameAt(motion.appear + 0.025).creators[index]!;
      const after = frameAt(motion.appear + 0.05).creators[index]!;
      expect(before.hidden).toBe(true);
      expect(during.hidden).toBe(false);
      expect(during.pop).toBeGreaterThan(0);
      expect(during.linkEnd[0]).not.toBe(during.x);
      expect(after.pop).toBe(1);
      expect(after.status).toBe('unknown');
      // 在最外圈
      const [orbit] = motion.stops[0]!;
      expect(orbit).toBe(1);
    });
    expect(frameAt(0.25).creators.map((creator) => creator.status)).toEqual([
      'unknown',
      'unknown',
      'unknown',
      'unknown',
    ]);
  });

  it('往里走一圈：到第 2 圈「待确认」，到第 3 圈「已确认」，每到一圈头像外面开一个小圈', () => {
    const statusAt = (progress: number) =>
      frameAt(progress).creators.map((creator) => creator.status);

    // @slowmornings.co 0.30–0.40、0.46–0.56、0.66–0.78；@kenji.runs 0.36–0.46、0.54–0.66；
    // @noor.on.the.go 0.50–0.60；@trailvolt 不动
    expect(statusAt(0.399)).toEqual([
      'unknown',
      'unknown',
      'unknown',
      'unknown',
    ]);
    expect(statusAt(0.4)).toEqual(['wait', 'unknown', 'unknown', 'unknown']);
    expect(statusAt(0.46)).toEqual(['wait', 'wait', 'unknown', 'unknown']);
    expect(statusAt(0.56)).toEqual(['ok', 'wait', 'unknown', 'unknown']);
    expect(statusAt(0.6)).toEqual(['ok', 'wait', 'wait', 'unknown']);
    expect(statusAt(0.66)).toEqual(['ok', 'ok', 'wait', 'unknown']);
    expect(statusAt(0.78)).toEqual(['ok', 'ok', 'wait', 'unknown']);
    expect(frameAt(0.78).creators[0]!.stage).toBe(3);

    // 小圈在到达后的 0.05 里散开
    expect(frameAt(0.4).creators[0]!.halo.opacity).toBe(0);
    expect(frameAt(0.425).creators[0]!.halo.opacity).toBeGreaterThan(0);
    expect(frameAt(0.45).creators[0]!.halo.opacity).toBeCloseTo(0, 9);
    // 出现那一下不开
    expect(frameAt(0.165).creators[0]!.halo.opacity).toBe(0);
  });

  it('0.78 → 1：停住', () => {
    const settled = (progress: number) =>
      frameAt(progress, 0, 0).creators.map((creator) => [
        creator.x,
        creator.y,
        creator.status,
      ]);
    expect(settled(0.78)).toEqual(settled(1));
    expect(settled(0.9)).toEqual(settled(1));
  });

  it('往回滚原样倒回去：同一个进度、同一个时刻，算出来的一模一样', () => {
    for (const progress of [0.1, 0.33, 0.5, 0.71, 0.95]) {
      expect(frameAt(progress, 2.5)).toEqual(frameAt(progress, 2.5));
    }
  });
});

describe('一直在动的', () => {
  it('没写名字的小星沿轨道转，越靠里越快', () => {
    const start = frameAt(1, 0).minorStars;
    const later = frameAt(1, 10).minorStars;
    const moved = start.map((star, index) =>
      Math.hypot(later[index]!.x - star.x, later[index]!.y - star.y),
    );
    expect(moved.every((distance) => distance > 1)).toBe(true);
  });

  it('四位达人轻轻摆，正负 1.6 度；场景刚建好时幅度从 0 升上来', () => {
    const still = SETTLED_FRAME.creators[3]!;
    const swaying = frameAt(1, 3.2).creators[3]!;
    const resting = frameAt(1, 3.2, 0).creators[3]!;
    expect(
      Math.hypot(swaying.x - still.x, swaying.y - still.y),
    ).toBeGreaterThan(1);
    expect(resting.x).toBeCloseTo(still.x, 9);
  });

  it('四步都做完的那位：每 4.6 秒一个小点沿线回到品牌，品牌圆点鼓到 1.09', () => {
    expect(frameAt(0.77, 0.5).delivery).toBeNull();
    const done = frameAt(1, 0.65);
    expect(done.delivery).not.toBeNull();
    expect(done.delivery!.opacity).toBe(1);
    // 1.3 秒到品牌，接着鼓一下
    expect(frameAt(1, 1.3).delivery).toBeNull();
    expect(frameAt(1, 1.3 + 0.26).brandRadius).toBeCloseTo(BRAND.r * 1.09, 6);
    expect(frameAt(1, 2.5).brandRadius).toBe(BRAND.r);
    // 4.6 秒一个周期（达人自己在轻摆，把摆的幅度关掉再比）
    const first = frameAt(1, 0.65, 0).delivery!;
    const next = frameAt(1, 4.6 + 0.65, 0).delivery!;
    expect(next.x).toBeCloseTo(first.x, 6);
    expect(next.y).toBeCloseTo(first.y, 6);
    expect(next.opacity).toBeCloseTo(first.opacity, 6);
  });

  it('鼠标移动时轨道面偏：倾斜正负 2 度、压扁正负 0.035，两层星空反方向移', () => {
    const corner = starMapFrame({
      progress: 1,
      time: 0,
      pointer: { x: 1, y: 1 },
      ambient: 0,
    });
    expect(corner.plane.tilt).toBeCloseTo(-6, 9);
    expect(corner.plane.squash).toBeCloseTo(0.365, 9);
    expect(corner.sky.far).toEqual([-7, -5]);
    expect(corner.sky.near).toEqual([-16, -11]);
  });
});

describe('和小样逐帧对照', () => {
  /** 在假浏览器里跑小样的脚本。小样留了 window.__frame(p, t)，按进度和时刻画一帧 */
  function runPrototype() {
    const window = new Window({ width: 1440, height: 900 });
    const document = window.document;
    document.body.innerHTML = prototypeHtml.slice(
      prototypeHtml.indexOf('<body>') + '<body>'.length,
      prototypeHtml.indexOf('<script>'),
    );
    const scope: Record<string, unknown> = {
      document,
      matchMedia: () => ({ matches: false }),
      innerWidth: 1440,
      innerHeight: 900,
      scrollY: 0,
      scrollTo() {},
      performance: { now: () => 0 },
      // 不让它自己一帧一帧跑：只在测试调用 __frame 时画
      requestAnimationFrame: () => 1,
      cancelAnimationFrame() {},
      addEventListener() {},
    };
    scope.window = scope;
    // 小样的脚本是给浏览器写的，读的是全局的 document、innerWidth 这些：用 with 把它们换成假的
    new Function('scope', `with (scope) {\n${script}\n}`)(scope);
    const draw = scope.__frame as (progress: number, time: number) => void;

    // 假浏览器的元素类型和标准 DOM 的不一样，这里按标准 DOM 用
    const $ = (selector: string) =>
      [...document.querySelectorAll(selector)] as unknown as Element[];
    const byId = (id: string) =>
      document.getElementById(id) as unknown as HTMLElement;
    return {
      at(progress: number, time: number) {
        // 品牌圆点鼓不鼓看的是上一帧有没有作品回来：画两遍
        draw(progress, time);
        draw(progress, time);
      },
      sky: byId('sky'),
      far: byId('sfar'),
      near: byId('snear'),
      orbits: $('.orb'),
      names: $('#names span') as unknown as HTMLElement[],
      minorLines: $('.osp'),
      minorStars: $('.odot'),
      links: $('.csp'),
      halos: $('.halo'),
      avatars: $('#creators .av') as unknown as HTMLElement[],
      labels: $('#creators .lb') as unknown as HTMLElement[],
      statuses: $('#creators .lb b'),
      pulse: byId('pulse'),
      sun: byId('sun'),
      legend: byId('legend'),
    };
  }

  const prototype = runPrototype();
  const PROGRESS = Array.from({ length: 101 }, (_, index) => index / 100);
  // 小样里品牌圆点和名字在打开页面的头 1 秒弹出来（这一屏在页面下面，站点不做这一下），所以从 1 秒以后比
  const TIMES = [1, 2.2, 3.9, 5.75, 11.3];

  const close = (actual: number, expected: number, within: number) =>
    Math.abs(actual - expected) <= within;

  function compare(progress: number, time: number): string[] {
    prototype.at(progress, time);
    const frame = frameAt(progress, time);
    const problems: string[] = [];
    const check = (
      what: string,
      actual: number,
      expected: number,
      within = 0.06,
    ) => {
      if (!close(actual, expected, within)) {
        problems.push(
          `p=${progress} t=${time} ${what}：小样 ${expected}，这里 ${actual}`,
        );
      }
    };
    const attr = (element: Element, name: string) =>
      Number(element.getAttribute(name));

    // 星空
    check(
      '星空的不透明度',
      frame.sky.opacity,
      Number(prototype.sky.style.opacity),
      0.001,
    );
    check(
      '星空的缩放',
      frame.sky.scale,
      numbers(prototype.sky.style.transform)[0]!,
      0.0001,
    );
    const [farX, farY] = numbers(prototype.far.getAttribute('transform'));
    const [nearX, nearY] = numbers(prototype.near.getAttribute('transform'));
    check('远的星空', frame.sky.far[1], farY!, 0.006);
    check('近的星空', frame.sky.near[1], nearY!, 0.006);
    check('远的星空 x', frame.sky.far[0], farX!, 0.006);
    check('近的星空 x', frame.sky.near[0], nearX!, 0.006);

    // 轨道和名字
    frame.orbits.forEach((orbit, index) => {
      const element = prototype.orbits[index]!;
      check(
        `第 ${index + 1} 圈画出来的长度`,
        1 - orbit.drawn,
        attr(element, 'stroke-dashoffset'),
        0.0001,
      );
      check(`第 ${index + 1} 圈的短半轴`, orbit.ry, attr(element, 'ry'), 0.006);
      check(
        `第 ${index + 1} 圈的倾斜`,
        frame.plane.tilt,
        numbers(element.getAttribute('transform'))[0]!,
        0.001,
      );
      const name = prototype.names[index]!;
      const [x, y] = numbers(name.style.transform);
      check(
        `第 ${index + 1} 圈名字的不透明度`,
        frame.names[index]!.opacity,
        Number(name.style.opacity),
        0.001,
      );
      check(`第 ${index + 1} 圈名字的右边缘`, frame.names[index]!.right, x!);
      check(`第 ${index + 1} 圈名字的顶边`, frame.names[index]!.top, y!);
    });

    // 没写名字的小星
    frame.minorStars.forEach((star, index) => {
      const dot = prototype.minorStars[index]!;
      const line = prototype.minorLines[index]!;
      const shown = attr(dot, 'opacity') > 0;
      if (shown === star.hidden) {
        problems.push(
          `p=${progress} 第 ${index} 颗小星：小样 ${shown ? '出现' : '没出现'}`,
        );
        return;
      }
      if (star.hidden) return;
      check(`第 ${index} 颗小星 x`, star.x, attr(dot, 'cx'));
      check(`第 ${index} 颗小星 y`, star.y, attr(dot, 'cy'));
      check(`第 ${index} 颗小星的半径`, star.r, attr(dot, 'r'), 0.006);
      const paint = numbers(dot.getAttribute(index < 8 ? 'stroke' : 'fill'));
      check(`第 ${index} 颗小星的明暗`, star.alpha, paint[3]!, 0.006);
      const [, , endX, endY] = numbers(line.getAttribute('d'));
      check(`第 ${index} 颗小星的连线 x`, star.lineEnd[0], endX!);
      check(`第 ${index} 颗小星的连线 y`, star.lineEnd[1], endY!);
      check(
        `第 ${index} 颗小星的连线明暗`,
        star.lineAlpha,
        attr(line, 'opacity'),
        0.0006,
      );
    });

    // 四位达人
    frame.creators.forEach((creator, index) => {
      const avatar = prototype.avatars[index]!;
      const label = prototype.labels[index]!;
      const link = prototype.links[index]!;
      const halo = prototype.halos[index]!;
      const who = CREATORS[index]!.handle;
      const shown = Number(avatar.style.opacity) > 0;
      if (shown === creator.hidden) {
        problems.push(
          `p=${progress} ${who}：小样 ${shown ? '出现' : '没出现'}`,
        );
        return;
      }
      if (creator.hidden) return;
      const [x, y, scale] = numbers(avatar.style.transform);
      check(`${who} x`, creator.x, x!);
      check(`${who} y`, creator.y, y!);
      // 小样的头像是 86px 的图按直径缩放
      check(
        `${who} 头像的缩放`,
        (creator.diameter * creator.pop) / 86,
        scale!,
        0.0006,
      );
      check(
        `${who} 文字的不透明度`,
        creator.labelOpacity,
        Number(label.style.opacity),
        0.001,
      );
      // translate(x, y) 再挪半个（或一整个）自己，最后是 scale(f)
      const labelValues = numbers(label.style.transform);
      check(
        `${who} 文字挨着头像的那一边`,
        creator.labelAnchor[0],
        labelValues[0]!,
      );
      check(`${who} 文字的高度`, creator.labelAnchor[1], labelValues[1]!);
      // 小样的账号名是 34px 按远近缩放
      check(
        `${who} 账号名的字号`,
        creator.handleSize / 34,
        labelValues[labelValues.length - 1]!,
        0.0006,
      );
      if (
        prototype.statuses[index]!.textContent !== STATUS_LABELS[creator.status]
      ) {
        problems.push(
          `p=${progress} ${who} 状态：小样「${prototype.statuses[index]!.textContent}」，这里「${STATUS_LABELS[creator.status]}」`,
        );
      }
      const dash = link.getAttribute('stroke-dasharray');
      const style = LINK_STYLES[creator.status];
      if ((style.dash ?? 'none') !== dash) {
        problems.push(
          `p=${progress} ${who} 线型：小样 ${dash}，这里 ${style.dash}`,
        );
      }
      check(`${who} 连线的明暗`, style.alpha, attr(link, 'opacity'), 0.0001);
      const [, , endX, endY] = numbers(link.getAttribute('d'));
      check(`${who} 连线 x`, creator.linkEnd[0], endX!);
      check(`${who} 连线 y`, creator.linkEnd[1], endY!);
      check(`${who} 小圈的半径`, creator.halo.r, attr(halo, 'r'));
      check(
        `${who} 小圈的明暗`,
        creator.halo.opacity,
        attr(halo, 'opacity'),
        0.0006,
      );
    });

    // 作品回来、品牌圆点鼓一下、右下角那句
    const pulse = attr(prototype.pulse, 'opacity');
    check('作品小点的明暗', frame.delivery?.opacity ?? 0, pulse, 0.001);
    if (frame.delivery && pulse > 0) {
      check('作品小点 x', frame.delivery.x, attr(prototype.pulse, 'cx'));
      check('作品小点 y', frame.delivery.y, attr(prototype.pulse, 'cy'));
    }
    // 小样打开页面的头 0.7 秒品牌圆点弹出来，站点不做这一下
    if (time >= 0.7) {
      check(
        '品牌圆点的半径',
        frame.brandRadius,
        attr(prototype.sun, 'r'),
        0.006,
      );
    }
    check(
      '右下角那句',
      frame.hint,
      Number(prototype.legend.style.opacity),
      0.001,
    );

    return problems;
  }

  it.each(TIMES)('时刻 %s 秒，进度 0 到 1 每 0.01 一帧', (time) => {
    const problems = PROGRESS.flatMap((progress) => compare(progress, time));
    expect(problems).toEqual([]);
  });

  it('作品回来的那一下（小点在路上、品牌圆点在鼓）也对得上', () => {
    const problems = [0.3, 0.9, 1.2, 1.45, 1.6, 4.6 + 0.4].flatMap((time) =>
      compare(1, time),
    );
    expect(problems).toEqual([]);
  });
});
