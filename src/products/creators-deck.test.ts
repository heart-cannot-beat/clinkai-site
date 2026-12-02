// 产品页第 3 屏每个人往前走一步（#56）：数和小样 design/motion/products-prototype/ 逐项比，
// 再按时间走一遍：几点走第一步、每步多久、八位按什么顺序轮流、字跟着位置换、图没到时位置 0 空着。
import { describe, expect, it } from 'vitest';
import prototype from '../../design/motion/products-prototype/index.html?raw';
import { cubicBezier } from '../home/wall-renew-motion';
import {
  createDeckSchedule,
  DECK_CREATORS,
  DECK_ENTER,
  DECK_EXIT,
  DECK_PLACES,
  DECK_PREFETCH_PLACE,
  DECK_PUSH,
  DECK_SLIDE,
  DECK_SLIDE_EASE,
  DECK_START,
  DECK_STEP,
  DECK_TIMING,
  DECK_WORK_PLACE,
  deckFrame,
  deckPush,
  deckShotOffsets,
  deckShotTransform,
  deckTagBox,
  type DeckCardFrame,
} from './creators-deck';

/** 小样脚本里 CREATORS 那一段 */
const creators = prototype.slice(
  prototype.indexOf('// ================= CREATORS'),
);
const css = prototype.slice(
  prototype.indexOf('<style>'),
  prototype.indexOf('</style>'),
);
const json = <T>(name: string): T => {
  const match = new RegExp(
    `\\b${name}=(\\[[^;]*?\\]|\\{[^}]*\\})(?=[;,])`,
  ).exec(creators);
  if (!match) throw new Error(`小样里找不到 ${name}`);
  return JSON.parse(match[1]!) as T;
};
const constant = (name: string) => {
  const match = new RegExp(`\\b${name}=(\\d+)`).exec(creators);
  if (!match) throw new Error(`小样里找不到 ${name}`);
  return Number(match[1]);
};

const { first, move, gap } = DECK_TIMING;
const allReady = createDeckSchedule(() => -Infinity);
/** 每一步结束、停下来的那一刻 */
const restingAt = (step: number) =>
  first + step * DECK_STEP + gap * 4 + move + 50;
/** 四个位置上各是哪一位（下标是位置） */
function placesAt(frames: DeckCardFrame[]): (string | null)[] {
  const at: (string | null)[] = [null, null, null, null];
  frames.forEach((frame, creator) => {
    if (frame.opacity < 1) return;
    const place = DECK_PLACES.findIndex(
      (p) =>
        Math.abs(p.x - frame.pose.x) < 0.01 &&
        Math.abs(p.w - frame.pose.w) < 0.01,
    );
    if (place >= 0) at[place] = DECK_CREATORS[creator]!.handle;
  });
  return at;
}

describe('第 3 屏的数照小样', () => {
  it('四个位置：步骤、状态、色点、左、上、宽、转角、去色、亮度、账号名字号', () => {
    const places = json<
      {
        step: string;
        dot: string;
        status: string;
        x: number;
        y: number;
        w: number;
        turn: number;
        grey: number;
        bright: number;
        fs: number;
      }[]
    >('PL');
    const DOTS = {
      unknown: 'rgba(230,228,223,0.55)',
      wait: '#E6B450',
      ok: '#7FD39A',
    };

    expect(
      DECK_PLACES.map((p) => ({
        step: p.step,
        dot: DOTS[p.status],
        status: p.statusLabel,
        x: p.x,
        y: p.y,
        w: p.w,
        turn: p.turn,
        grey: p.grey,
        bright: p.bright,
        fs: p.fs,
      })),
    ).toEqual(places);
  });

  it('进来、离开时在屏幕外的位置；开场时谁在哪', () => {
    expect(DECK_ENTER).toEqual(json('IN'));
    expect(DECK_EXIT).toEqual(json('OUT'));
    expect(DECK_START).toEqual(json('START'));
  });

  it('时长：开头 1800ms，每位移动 1150ms，每隔 240ms 跟上一个，停 3300ms；一步 5410ms', () => {
    expect(first).toBe(constant('FIRST'));
    expect(move).toBe(constant('MOVE'));
    expect(gap).toBe(constant('GAP'));
    expect(DECK_TIMING.hold).toBe(constant('HOLD'));
    expect(creators).toContain('nextAt=T+GAP*4+MOVE+HOLD');
    expect(DECK_STEP).toBe(5410);
    expect(creators).toContain(
      `setTimeout(()=>swap(c,to),MOVE*${String(DECK_TIMING.swapAt).replace('0.', '.')})`,
    );
    expect(creators).toContain(
      `row.classList.remove('swap')},${DECK_TIMING.swapAfter})`,
    );
    expect(css).toContain(
      `.tag .row{display:flex;align-items:center;gap:7px;margin-top:6px;font-size:13px;transition:opacity .${DECK_TIMING.swapFade / 100}s}`,
    );
    expect(css).toContain(`opacity .${DECK_TIMING.fade / 100}s ease`);
    expect(css).toContain('transform 1.15s cubic-bezier(.6,0,.2,1)');
  });

  it('八位达人的两个画面和账号名，按出场顺序（#78）；两个画面一起推近 11 秒、1.08 倍，起点各错开 1.7 秒', () => {
    const cards = [
      ...prototype.matchAll(
        /data-k="(\d)"><div class="pics" style="animation-delay: (-?[\d.]+)s"><img class="pic daily" src="[^"]*\/([^/"]+)" alt="">(?:<img class="pic work" src="[^"]*\/([^/"]+)" alt="">|<video class="pic work"[^>]*poster="[^"]*\/([^/"]+)"><source src="[^"]*\/([^/"]+)\.webm")[\s\S]*?<span class="h" lang="en">([^<]+)</g,
      ),
    ];
    expect(
      cards.map(([, , , daily, work, poster, video, handle]) => ({
        handle,
        daily,
        work: work ?? poster,
        ...(video ? { video } : {}),
      })),
    ).toEqual(DECK_CREATORS);
    cards.forEach(([, k, delay]) => {
      expect(Number(delay)).toBeCloseTo(
        (-Number(k) * DECK_PUSH.stagger) / 1000,
        6,
      );
    });
    expect(css).toContain(
      `.cc .pics{position:absolute;inset:0;animation:push ${DECK_PUSH.period / 1000}s ease-in-out infinite alternate}`,
    );
    expect(css).toContain(`to{transform:scale(${DECK_PUSH.scale})}`);
  });

  it('换画面（#78）：移动到 38% 时和换字同一刻往上滑，420ms，cubic-bezier(0.3, 0, 0.2, 1)；走到位置 2 时预取', () => {
    expect(css).toContain(
      `transition:transform .${DECK_SLIDE.duration / 10}s cubic-bezier(.3,0,.2,1)`,
    );
    expect(DECK_SLIDE_EASE(0.5)).toBeCloseTo(cubicBezier(0.3, 0, 0.2, 1)(0.5));
    expect(css).toContain('.cc .pic.work{transform:translateY(100%)}');
    expect(css).toContain('.cc.done .pic.daily{transform:translateY(-100%)}');
    expect(creators).toContain(
      `if(to===${DECK_WORK_PLACE})setTimeout(()=>finish(c),MOVE*${String(DECK_TIMING.swapAt).replace('0.', '.')})`,
    );
    expect(creators).toContain(
      `if(to===${DECK_PREFETCH_PLACE}&&vid(c))vid(c).preload='auto'`,
    );
  });

  it('账号名那一块离卡片左边 max(12, 宽 × 0.055)；位置 3 放在卡片底部（照静态帧）', () => {
    expect([0, 1, 2, 3].map(deckTagBox)).toEqual([
      { left: 12, top: 12, fontSize: 15 },
      { left: 13, top: 13, fontSize: 17 },
      { left: 18, top: 18, fontSize: 20 },
      { left: 29, top: 837, fontSize: 30 },
    ]);
  });
});

describe('第 3 屏每个人往前走一步', () => {
  it('开头 1800ms 是静态帧：前四位在位置 3、2、1、0，后四位藏着', () => {
    const frames = deckFrame(allReady, first - 1);
    expect(placesAt(frames)).toEqual([
      '@campfire.amps',
      '@kenji.runs',
      '@meili.mornings',
      '@slowpour.sunday',
    ]);
    expect(frames.slice(4).every((frame) => frame.opacity === 0)).toBe(true);
  });

  it('@meili.mornings 顶替 @noor.on.the.go，排第 2 位；开场约 3 秒内就走到「收作品」，带货作品是视频', () => {
    const meili = DECK_CREATORS.findIndex(
      (creator) => creator.handle === '@meili.mornings',
    );
    expect(meili).toBe(1);
    expect(DECK_CREATORS.map((creator) => creator.handle)).not.toContain(
      '@noor.on.the.go',
    );
    expect(DECK_CREATORS.filter((creator) => creator.video)).toEqual([
      DECK_CREATORS[meili],
    ]);
    // 第一步里第二个动：晚 240ms 开始，移动到 38% 时滑上来
    const slideAt = first + gap + DECK_TIMING.swapAt * move;
    expect(slideAt).toBeLessThan(3000);
    expect(deckFrame(allReady, slideAt - 1)[meili]!.work).toBe(0);
    expect(deckFrame(allReady, slideAt + 1)[meili]!.work).toBeGreaterThan(0);
  });

  it('约 1.8 秒后走第一步：走得最远的先动，后面的每隔 240ms 跟上一个，最后等着的那位从左边进来', () => {
    const frames = deckFrame(allReady, first + 100);
    // 位置 3 的那位已经在往右走、淡出；位置 0 的那位还没动
    expect(frames[0]!.pose.x).toBeGreaterThan(DECK_PLACES[3]!.x);
    expect(frames[0]!.opacity).toBeLessThan(1);
    expect(frames[3]!.pose.x).toBe(DECK_PLACES[0]!.x);
    expect(frames[4]!.opacity).toBe(0);

    const entering = deckFrame(allReady, first + 4 * gap + move / 2)[4]!;
    expect(entering.opacity).toBe(1);
    expect(entering.pose.x).toBeGreaterThan(DECK_ENTER.x);
    expect(entering.pose.x).toBeLessThan(DECK_PLACES[0]!.x);
  });

  it('每次停下来四个位置上各有一位；八位按 motion.md 的顺序轮流，走完八位第一位再从左边进来', () => {
    const order = DECK_CREATORS.map((c) => c.handle);
    for (let step = 0; step < 12; step += 1) {
      const at = placesAt(deckFrame(allReady, restingAt(step)));
      // 第 step 步走完：位置 0 上是第 step + 4 位（八位一圈）
      expect(at, `第 ${step + 1} 步`).toEqual([
        order[(step + 4) % 8],
        order[(step + 3) % 8],
        order[(step + 2) % 8],
        order[(step + 1) % 8],
      ]);
    }
  });

  it('步骤和状态的字跟着位置换：移动到 38% 时那一行淡出、换字、再淡入', () => {
    // 第一步里第 2 位（@meili.mornings）从位置 2 走到 3，晚 240ms 开始
    const start = first + gap;
    const at = (u: number) => deckFrame(allReady, start + u)[1]!;
    expect(at(400)).toMatchObject({ words: 2, rowOpacity: 1 });
    expect(at(437 + 100).words).toBe(2);
    expect(at(437 + 100).rowOpacity).toBeLessThan(1);
    expect(at(437 + 205)).toMatchObject({ words: 2, rowOpacity: 0 });
    expect(at(437 + 215).words).toBe(3);
    expect(at(437 + 210 + 200)).toMatchObject({ words: 3, rowOpacity: 1 });
    // 停下来以后每张卡片写的都是它所在位置的字
    for (let step = 0; step < 8; step += 1) {
      const frames = deckFrame(allReady, restingAt(step));
      frames.forEach((frame) => {
        if (frame.opacity < 1) return;
        const place = DECK_PLACES.findIndex((p) => p.x === frame.pose.x);
        expect(frame.words).toBe(place);
        expect(frame.tag).toEqual(deckTagBox(place));
      });
    }
  });

  it('叠放：位置越靠后的压在越上面', () => {
    const frames = deckFrame(allReady, restingAt(2));
    frames.forEach((frame) => {
      if (frame.opacity < 1) return;
      const place = DECK_PLACES.findIndex((p) => p.x === frame.pose.x);
      expect(frame.z).toBe(place + 1);
    });
  });

  it('轮到谁进场而他的图还没到：这一步位置 0 先空着，下一步再进来（顺序不变）', () => {
    // 第 5 位（@chargedmiles.co）的图到得很晚：第 1 步进不来，第 2 步进来
    const late = 4;
    const ready: (number | undefined)[] = DECK_CREATORS.map(() => -Infinity);
    ready[late] = undefined;
    const schedule = createDeckSchedule((creator) => ready[creator]);

    const afterFirst = placesAt(deckFrame(schedule, restingAt(0)));
    expect(afterFirst).toEqual([
      null,
      '@campfire.amps',
      '@kenji.runs',
      '@meili.mornings',
    ]);
    ready[late] = restingAt(0);
    const afterSecond = placesAt(deckFrame(schedule, restingAt(1)));
    expect(afterSecond).toEqual([
      '@chargedmiles.co',
      null,
      '@campfire.amps',
      '@kenji.runs',
    ]);
    const afterThird = placesAt(deckFrame(schedule, restingAt(2)));
    expect(afterThird[0]).toBe('@three.drops.daily');
  });

  it('同一个时刻画出来一样：倒着问、跳着问都一样', () => {
    const times = [
      restingAt(5),
      first + 300,
      restingAt(1) + 1000,
      restingAt(9),
    ];
    const fresh = createDeckSchedule(() => -Infinity);
    for (const time of times) {
      expect(deckFrame(fresh, time)).toEqual(deckFrame(allReady, time));
    }
  });

  it('画面推近：时间 0 时第一位是 1 倍，5.5 秒到一半，11 秒到 1.08 倍再往回；后面的起点各错开 1.7 秒', () => {
    expect(deckPush(0, 0)).toBe(1);
    expect(deckPush(0, 5500)).toBeCloseTo(1.04, 6);
    expect(deckPush(0, 11000)).toBeCloseTo(1.08, 6);
    expect(deckPush(0, 16500)).toBeCloseTo(1.04, 6);
    expect(deckPush(0, 22000)).toBeCloseTo(1, 6);
    expect(deckPush(1, 0)).toBeCloseTo(deckPush(0, 1700), 9);
  });
});

describe('状态：「收作品」写「已交稿」（#78）', () => {
  it('位置 3 的状态是「已交稿」，位置 2 是「已确认」，两个都是绿点', () => {
    expect([DECK_PLACES[2]!.statusLabel, DECK_PLACES[2]!.status]).toEqual([
      '已确认',
      'ok',
    ]);
    expect([DECK_PLACES[3]!.statusLabel, DECK_PLACES[3]!.status]).toEqual([
      '已交稿',
      'ok',
    ]);
    expect(DECK_PLACES.map((place) => place.statusLabel)).toEqual([
      '未知',
      '待确认',
      '已确认',
      '已交稿',
    ]);
  });

  it('换成「已交稿」和带货作品往上滑是同一刻：移动到 38% 时', () => {
    // 第一步里 @meili.mornings 从位置 2 走到 3
    const swap = first + gap + DECK_TIMING.swapAt * move;
    const at = (u: number) => deckFrame(allReady, swap + u)[1]!;
    expect(at(-1)).toMatchObject({ words: 2, rowOpacity: 1, work: 0 });
    // 那一行开始淡出的同一刻，画面开始往上滑
    expect(at(1).rowOpacity).toBeLessThan(1);
    expect(at(1).work).toBeGreaterThan(0);
    // 淡完换字的时候「已交稿」出来，画面还在滑
    expect(at(DECK_TIMING.swapAfter).words).toBe(3);
  });
});

describe('每位达人两个画面（#78）', () => {
  /** 两圈多：每 10ms 看一次 */
  const times = Array.from(
    { length: Math.ceil((first + 17 * DECK_STEP) / 10) },
    (_, i) => i * 10,
  );

  it('位置 0、1、2 上的卡片露出来的是平时的内容，带货作品只在位置 3 露出来；任何时刻都是', () => {
    for (const time of times) {
      deckFrame(allReady, time).forEach((frame, creator) => {
        const label = `${time}ms，${DECK_CREATORS[creator]!.handle}`;
        // 在位置 0、1、2，或者正往这几个位置走：一点带货作品都没露
        if (frame.toward !== null && frame.toward < DECK_WORK_PLACE) {
          expect(frame.work, label).toBe(0);
        }
        // 露出带货作品的：在位置 3、正往位置 3 走，或者正从位置 3 离开（字还是「收作品」）
        if (frame.work > 0) {
          expect(
            frame.toward === DECK_WORK_PLACE ||
              (frame.toward === null && frame.words === DECK_WORK_PLACE),
            label,
          ).toBe(true);
        }
        // 停在位置 3 上的，带货作品整个露着
        if (frame.opacity === 1 && frame.pose.x === DECK_PLACES[3]!.x) {
          expect(frame.work, label).toBe(1);
        }
      });
    }
  });

  it('只在从位置 2 走向 3 时换：移动到 38% 开始往上滑，420ms 滑完；别的步不换', () => {
    // 第一步里 @meili.mornings 从 2 走到 3（晚 240ms 开始）
    const slide = first + gap + DECK_TIMING.swapAt * move;
    const meili = (time: number) => deckFrame(allReady, time)[1]!.work;
    expect(meili(slide)).toBe(0);
    expect(meili(slide + DECK_SLIDE.duration / 2)).toBeCloseTo(
      DECK_SLIDE_EASE(0.5),
      9,
    );
    expect(meili(slide + DECK_SLIDE.duration)).toBe(1);
    expect(meili(first + gap + move)).toBe(1);
    // 同一步里 @kenji.runs 从 1 走到 2、@campfire.amps 从 0 走到 1：一直是平时的内容
    for (const u of [0, 400, 600, 900, move]) {
      const frames = deckFrame(allReady, first + 2 * gap + u);
      expect(frames[2]!.work).toBe(0);
      expect(frames[3]!.work).toBe(0);
    }
  });

  it('离开以后在屏幕外放回平时的内容：离开的路上还是带货作品（淡出），走完就放回去，不带过渡', () => {
    // 第一步里 @slowpour.sunday 从位置 3 离开
    const leave = (u: number) => deckFrame(allReady, first + u)[0]!;
    expect(leave(100).work).toBe(1);
    expect(leave(move - 1).work).toBe(1);
    expect(leave(move - 1).opacity).toBe(0);
    expect(leave(move).work).toBe(0);
    expect(leave(move).opacity).toBe(0);
    // 下一圈从左边进来时是平时的内容
    expect(deckFrame(allReady, restingAt(4))[0]!.work).toBe(0);
  });

  it('什么时候预取带货作品：开场时 @meili.mornings 已经在位置 2；别人开始往位置 2 走的那一刻', () => {
    const start = deckFrame(allReady, 0);
    expect(start.map((frame) => frame.toward)).toEqual([
      3,
      2,
      1,
      0,
      null,
      null,
      null,
      null,
    ]);
    // 第一步里 @kenji.runs 第三个动（晚 480ms）
    expect(deckFrame(allReady, first + 2 * gap - 1)[2]!.toward).toBe(1);
    expect(deckFrame(allReady, first + 2 * gap)[2]!.toward).toBe(
      DECK_PREFETCH_PLACE,
    );
  });

  it('两个画面各往下错开几成：0 时平时的内容在卡片里、带货作品在下面；1 时平时的内容在上面、带货作品在卡片里', () => {
    expect(deckShotOffsets(0)).toEqual({ daily: 0, work: 100 });
    expect(deckShotOffsets(1)).toEqual({ daily: -100, work: 0 });
    expect(deckShotOffsets(0.25)).toEqual({ daily: -25, work: 75 });
    expect(deckShotTransform(0)).toBe('');
    expect(deckShotTransform(100)).toBe('translateY(100%)');
    expect(deckShotTransform(-33.33333)).toBe('translateY(-33.333%)');
  });
});
