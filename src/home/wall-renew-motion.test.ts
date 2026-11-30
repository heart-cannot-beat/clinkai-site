import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it } from 'vitest';
import prototypeHtml from '../../design/motion/wall-renew-prototype/index.html?raw';
import designRounds from '../../design/wall/rounds.json';
import designWall from '../../design/wall/tiles.json';
import type { DesignRounds } from '../wall/renew';
import {
  badgeTransform,
  createRenewSchedule,
  cubicBezier,
  dimFilter,
  EASE,
  liftShadow,
  liftTransform,
  loopStart,
  planWallRenew,
  renewFrame,
  tickTransform,
  type FaceReady,
  type RoundSchedule,
} from './wall-renew-motion';
import { wallFrame, type WallMotionTile } from './wall-motion';
import {
  expectSameLook,
  prototypeTile,
  siteTile,
  type TileLook,
} from './wall-test-helpers';

// 第 2 屏「版本墙：自己翻新」的动法（W-01，#54）：design/motion.md「02 版本墙：自己翻新」，
// 数在 rounds.json，公式照小样 design/motion/wall-renew-prototype/。
// 小样的脚本原样拿来，在假浏览器里一毫秒一毫秒地推它自己的钟，记下每一格什么时候换面、往哪边转，
// 赢家什么时候抬起、落下，计数什么时候换，和这里排出来的逐项比。
// 进场那一段也比：它的飞法以旧小样 design/motion/wall-prototype/ 为准，新小样要飞得一样（W-02，#57）。

const rounds: DesignRounds = designRounds;
const timing = rounds.timingMs;
const winners = rounds.rounds.map((round) => round.winner);
const TILES: WallMotionTile[] = designWall.tiles.map((tile) => ({
  left: tile.left,
  top: tile.top,
  width: tile.width,
  height: tile.height,
  ratio: tile.ratio,
  language: tile.language,
  keyVisual: tile.keyVisual,
}));
const plan = planWallRenew(TILES, winners, timing);
const allReady: FaceReady = () => -Infinity;

/** 前几轮的排程（图都提前到了） */
function firstRounds(count: number): RoundSchedule[] {
  const schedule = createRenewSchedule(plan, allReady);
  const list: RoundSchedule[] = [];
  let time = loopStart(timing);
  while (list.length < count) {
    const round = schedule.roundAt(time)!;
    list.push(round);
    time = round.end;
  }
  return list;
}

// ---------- 在假浏览器里跑小样 ----------

/** 进场时看哪几个时刻：从母版独自站着到 39 张都落定，每 80ms 一次 */
const ENTRANCE_SAMPLES = Array.from(
  { length: 41 },
  (_, k) => timing.entranceDelay + (timing.entranceFlight * k) / 40,
);

interface PrototypeLog {
  /** 进场：ENTRANCE_SAMPLES 的每个时刻，40 格各是什么样子 */
  entrance: { time: number; tiles: TileLook[] }[];
  /** 每格每次换面：时刻、换成哪一面 */
  faces: { time: number; face: number }[][];
  /** 每格每次开始翻：时刻、往哪边转 */
  turns: { time: number; direction: number }[][];
  /** 每格每次翻到一半时的样子（时刻、角度、缩放、压暗） */
  poses: { time: number; angle: number; scale: number; shade: number }[][];
  /** 其余变暗（选出一张）的时刻 */
  dims: number[];
  /** 赢家：抬起、落下、落定的时刻，抬起来的变换和原点 */
  lifts: { up: number; transform: string; origin: string }[];
  drops: number[];
  settles: number[];
  /** 「胜出」出现：时刻、位置、用不用墨色底 */
  badges: { time: number; left: string; top: string; ink: boolean }[];
  badgeOffs: number[];
  counter: { time: number; text: string }[];
  caption: { time: number; text: string }[];
}

async function runPrototype(until: number): Promise<PrototypeLog> {
  const window = new Window({ width: 1440, height: 900 });
  const document = window.document;
  document.body.innerHTML = prototypeHtml.slice(
    prototypeHtml.indexOf('<body>') + '<body>'.length,
    prototypeHtml.lastIndexOf('<script>'),
  );
  const script = prototypeHtml.slice(
    prototypeHtml.lastIndexOf('<script>') + '<script>'.length,
    prototypeHtml.lastIndexOf('</script>'),
  );

  let now = 1;
  let frame: ((now: number) => void) | null = null;
  const timers: { at: number; run: () => void }[] = [];
  const exposed: { __t?: () => number } = {};
  const scope = {
    document,
    window: exposed,
    innerWidth: 1440,
    innerHeight: 900,
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame(callback: (now: number) => void) {
      frame = callback;
      return 1;
    },
    setTimeout(run: () => void, ms: number) {
      timers.push({ at: now + ms, run });
      return timers.length;
    },
    scrollTo() {},
    addEventListener() {},
  };
  // 小样的脚本是给浏览器写的，读的是全局的 document、requestAnimationFrame 这些：用 with 换成假的
  new Function('scope', `with (scope) {\n${script}\n}`)(scope);

  const tiles = [
    ...document.querySelectorAll('.t'),
  ] as unknown as HTMLElement[];
  const faces = tiles.map((tile) => [
    ...tile.querySelectorAll(':scope > .f'),
  ]) as unknown as HTMLElement[][];
  const shades = tiles.map((tile) =>
    tile.querySelector('.sh'),
  ) as unknown as HTMLElement[];
  const pill = document.getElementById('pill') as unknown as HTMLElement;
  const n = document.getElementById('n')!;
  const cap = document.getElementById('cap')!;

  const log: PrototypeLog = {
    entrance: [],
    faces: tiles.map(() => []),
    turns: tiles.map(() => []),
    poses: tiles.map(() => []),
    dims: [],
    lifts: [],
    drops: [],
    settles: [],
    badges: [],
    badgeOffs: [],
    counter: [],
    caption: [],
  };
  const shown = faces.map(() => 0);
  const turning = tiles.map(() => false);
  let dimmed = false;
  let up = -1;
  let lifted = -1;
  let badgeOn = false;
  let counter = n.textContent;
  let caption = cap.textContent;

  const flush = async () => {
    for (let k = 0; k < 12; k += 1) await Promise.resolve();
  };

  for (;;) {
    const callback = frame as ((now: number) => void) | null;
    frame = null;
    callback?.(now);
    for (const timer of timers.splice(0)) {
      if (timer.at <= now) timer.run();
      else timers.push(timer);
    }
    await flush();
    const time = exposed.__t!();
    if (time > until) break;

    if (ENTRANCE_SAMPLES.includes(time)) {
      log.entrance.push({ time, tiles: tiles.map(prototypeTile) });
    }

    tiles.forEach((tile, index) => {
      const face = faces[index]!.findIndex((element) => !element.hidden);
      if (face !== shown[index]) {
        log.faces[index]!.push({ time, face });
        shown[index] = face;
      }
      const transform = tile.style.transform;
      const turn = /rotateY\((-?[\d.]+)deg\) scale\(([\d.]+)\)/.exec(transform);
      if (turn && !tile.classList.contains('lift')) {
        const angle = Number(turn[1]);
        if (!turning[index] && angle !== 0) {
          log.turns[index]!.push({ time, direction: Math.sign(angle) });
          turning[index] = true;
        }
        log.poses[index]!.push({
          time,
          angle,
          scale: Number(turn[2]),
          shade: Number(shades[index]!.style.opacity),
        });
      } else {
        turning[index] = false;
      }
    });

    const anyDim = tiles.some((tile) => tile.classList.contains('dim'));
    if (anyDim && !dimmed) log.dims.push(time);
    dimmed = anyDim;

    const upIndex = tiles.findIndex((tile) => tile.classList.contains('up'));
    if (upIndex !== up) {
      if (upIndex >= 0) {
        log.lifts.push({
          up: time,
          transform: tiles[upIndex]!.style.transform,
          origin: tiles[upIndex]!.style.transformOrigin,
        });
      } else log.drops.push(time);
      up = upIndex;
    }
    const liftIndex = tiles.findIndex((tile) =>
      tile.classList.contains('lift'),
    );
    if (liftIndex !== lifted) {
      if (liftIndex < 0) log.settles.push(time);
      lifted = liftIndex;
    }

    const on = pill.classList.contains('on');
    if (on !== badgeOn) {
      if (on) {
        log.badges.push({
          time,
          left: pill.style.left,
          top: pill.style.top,
          ink: pill.classList.contains('ink'),
        });
      } else log.badgeOffs.push(time);
      badgeOn = on;
    }
    if (n.textContent !== counter) {
      counter = n.textContent;
      log.counter.push({ time, text: counter });
    }
    if (cap.textContent !== caption) {
      caption = cap.textContent;
      log.caption.push({ time, text: caption });
    }
    now += 1;
  }
  return log;
}

// 小样的钟一毫秒一毫秒走，等待都落在整毫秒上；这里排出来的时刻有小数。每过一轮最多差不到 1 毫秒
const close = (actual: number, expected: number, rounds: number) =>
  Math.abs(actual - expected) <= rounds + 1.01;

describe('第 2 屏「自己翻新」的动法和小样一致', () => {
  const ROUNDS = firstRounds(4);
  // 跑过一整圈（三轮，翻回第 1 轮）再加下一轮选出一张
  const UNTIL = ROUNDS[3]!.waveAt + 50;
  let log: PrototypeLog;

  beforeAll(async () => {
    log = await runPrototype(UNTIL);
  }, 60_000);

  it('rounds.json 的时长和小样脚本里写的是同一套数', () => {
    expect(prototypeHtml).toContain(`await sleep(${timing.entranceDelay})`);
    expect(prototypeHtml).toContain(
      `await tween(${timing.entranceFlight},flight)`,
    );
    expect(prototypeHtml).toContain(
      `await sleep(r===0?${timing.holdBeforeFirstPick}:${timing.holdBeforePick})`,
    );
    expect(prototypeHtml).toContain(`await sleep(${timing.lookAtWinner})`);
    expect(prototypeHtml).toContain(
      `o.d/far*${timing.waveSpread}+rnd(o.t.i+r*17)*${timing.waveJitter}`,
    );
    expect(prototypeHtml).toContain(`const TURN=${timing.turn}`);
    expect(prototypeHtml).toContain(`await sleep(end+${timing.afterWave})`);
    expect(prototypeHtml).toContain(`await sleep(${timing.afterDrop})`);
  });

  it('样式里的过渡和这里的缓动、时长、压暗程度一致', () => {
    const css = prototypeHtml.slice(0, prototypeHtml.indexOf('</style>'));
    expect(css).toContain(`transition:filter .${timing.dimOthers / 10}s ease`);
    expect(css).toContain('.t.dim{filter:grayscale(.7) brightness(.5)}');
    expect(css).toContain(
      `.t.lift{z-index:3;transition:transform .${timing.liftWinner / 10}s cubic-bezier(.2,.8,.2,1),box-shadow .${timing.dropWinner / 10}s ease`,
    );
    expect(css).toContain('.t.up{box-shadow:0 30px 70px rgba(0,0,0,.6)}');
    expect(css).toContain('.t.turn{z-index:2}');
    expect(css).toContain(
      '.sh{position:absolute;inset:0;background:#111110;opacity:0',
    );
    expect(css).toContain(
      'transform:translate(-100%,10px) scale(.7);transform-origin:100% 50%;transition:opacity .25s,transform .3s}',
    );
    expect(css).toContain(
      `.pill.on{opacity:1;transform:translate(-100%,0);transition:opacity .35s .${timing.badgeDelay / 100}s,transform .${timing.badgeIn / 100}s .${timing.badgeDelay / 100}s cubic-bezier(.2,1.5,.4,1)}`,
    );
    expect(css).toContain(
      `animation:tick .${timing.counterTick / 10}s cubic-bezier(.2,.8,.2,1)`,
    );
    expect(css).toContain(
      '@keyframes tick{from{transform:translateY(.45em);opacity:0}',
    );
    expect(css).toContain('.counter .s span{transition:opacity .28s}');
  });

  it('进场：每张小图的出发顺序、位置、倾斜、荡多远和原来第 2 屏的飞法（旧小样）一样', () => {
    expect(log.entrance.map((sample) => sample.time)).toEqual(ENTRANCE_SAMPLES);
    for (const { time, tiles } of log.entrance) {
      const progress = (time - timing.entranceDelay) / timing.entranceFlight;
      tiles.forEach((expected, index) => {
        expectSameLook(
          siteTile(plan.entrance, progress, index),
          expected,
          `进场 ${time}ms，第 ${index} 张`,
        );
      });
    }
  });

  it('每轮的「选出一张」在同一时刻：其余变暗，赢家抬到 rounds.json 写的位置', () => {
    expect(log.dims).toHaveLength(4);
    ROUNDS.forEach((round, n) => {
      expect(close(log.dims[n]!, round.pickAt, n), `第 ${n} 轮`).toBe(true);
      expect(close(log.lifts[n]!.up, round.pickAt, n)).toBe(true);
      const winner = winners[round.round]!;
      expect(log.lifts[n]!.transform.replaceAll(' ', '')).toBe(
        `translate(${winner.translate[0]}px,${winner.translate[1]}px)scale(${winner.scale})`,
      );
      expect(log.lifts[n]!.origin).toBe(winner.transformOrigin);
    });
  });

  it('「胜出」在选出时出现，位置、底色照 rounds.json；赢家落下时收起', () => {
    ROUNDS.forEach((round, n) => {
      const badge = log.badges[n]!;
      const winner = winners[round.round]!;
      expect(close(badge.time, round.pickAt, n)).toBe(true);
      expect(badge.left).toBe(`${winner.badge.right}px`);
      expect(badge.top).toBe(`${winner.badge.top}px`);
      expect(badge.ink).toBe(winner.badge.onLightBackground);
      if (n < 3) expect(close(log.badgeOffs[n]!, round.dropAt, n)).toBe(true);
    });
  });

  it('赢家落下、落定的时刻一样', () => {
    ROUNDS.slice(0, 3).forEach((round, n) => {
      expect(close(log.drops[n]!, round.dropAt, n), `第 ${n} 轮落下`).toBe(
        true,
      );
      expect(close(log.settles[n]!, round.settleAt, n), `第 ${n} 轮落定`).toBe(
        true,
      );
    });
  });

  it('每一格换面的时刻、换成哪一面、往哪边转都一样', () => {
    TILES.forEach((_, index) => {
      const expected: { time: number; face: number }[] = [];
      const directions: number[] = [];
      for (const round of ROUNDS.slice(0, 3)) {
        const winner = winners[round.round]!.index;
        if (index === winner) {
          // 赢家自己不翻：落定时换成下一轮那一面（内容一样）；第 3 轮之后它也翻回第 1 轮
          if (round.winnerTurnAt === null) {
            expected.push({ time: round.settleAt, face: round.next });
          } else {
            expected.push({
              time: round.winnerTurnAt + timing.turn / 2,
              face: round.next,
            });
            directions.push(1);
          }
        } else {
          expected.push({
            time: round.turnStarts[index]! + timing.turn / 2,
            face: round.next,
          });
          directions.push(plan.rounds[round.round]!.directions[index]!);
        }
      }
      const faces = log.faces[index]!;
      expect(
        faces.map((entry) => entry.face),
        `第 ${index} 格`,
      ).toEqual(expected.map((entry) => entry.face));
      faces.forEach((entry, k) => {
        expect(
          close(entry.time, expected[k]!.time, k),
          `第 ${index} 格第 ${k} 次`,
        ).toBe(true);
      });
      expect(
        log.turns[index]!.slice(0, directions.length).map(
          (turn) => turn.direction,
        ),
        `第 ${index} 格`,
      ).toEqual(directions);
    });
  });

  it('第一轮翻新时每一格每一毫秒的角度、缩放、压暗都一样', () => {
    const first = ROUNDS[0]!;
    const schedule = createRenewSchedule(plan, allReady);
    let compared = 0;
    TILES.forEach((_, index) => {
      for (const pose of log.poses[index]!) {
        if (pose.time >= first.end) continue;
        const frame = renewFrame(plan, schedule, pose.time);
        const turn = frame.tiles[index]!.turn;
        expect(turn, `第 ${index} 格 ${pose.time}`).not.toBeNull();
        expect(Math.abs(turn!.angle - pose.angle)).toBeLessThan(0.006);
        expect(Math.abs(turn!.scale - pose.scale)).toBeLessThan(0.0006);
        expect(Math.abs(turn!.shade - pose.shade)).toBeLessThan(0.0006);
        compared += 1;
      }
    });
    expect(compared).toBeGreaterThan(39 * 600);
  });

  it('计数：翻新开始时轮数加一，1 → 2 → 3 → 1；第二行第一次翻新时换句子，之后不再换回', () => {
    expect(log.counter.map((entry) => entry.text)).toEqual([
      '2',
      '3',
      '1',
      '2',
    ]);
    log.counter.forEach((entry, n) => {
      expect(close(entry.time, ROUNDS[n]!.waveAt, n)).toBe(true);
    });
    // 进场时小样第二行的数字跟着数，那些不算
    const changes = log.caption.filter(
      (entry) => entry.time >= loopStart(timing),
    );
    expect(changes.map((entry) => entry.text)).toEqual([
      '每一轮的结果，都喂给下一轮 · 示例',
    ]);
    // 小样用 setTimeout(…, 280) 换句子
    expect(close(changes[0]!.time, ROUNDS[0]!.waveAt + 280, 0)).toBe(true);
  });

  it('同一时刻最多有几张在翻：和小样一样多', () => {
    const schedule = createRenewSchedule(plan, allReady);
    const busiest = (count: (time: number) => number) => {
      let most = 0;
      for (let time = ROUNDS[0]!.waveAt; time < ROUNDS[2]!.end; time += 1) {
        most = Math.max(most, count(time));
      }
      return most;
    };
    const prototype = busiest(
      (time) =>
        log.poses.filter((poses) => poses.some((pose) => pose.time === time))
          .length,
    );
    const site = busiest(
      (time) =>
        renewFrame(plan, schedule, time).tiles.filter((tile) => tile.turn)
          .length,
    );
    // 照公式，最多的一刻有 23 张同时在翻（第 2 轮）。设计侧在 #54 定了：照公式，这不是另加的上限，
    // motion.md「一张小图怎么翻」写的就是这个数
    expect(prototype).toBe(23);
    expect(Math.abs(site - prototype)).toBeLessThanOrEqual(1);
  });
});

describe('排程', () => {
  const ROUNDS = firstRounds(7);

  it('进场约 3.7 秒：450ms 只有母版，之后 3200ms 飞完', () => {
    expect(loopStart(timing)).toBe(3650);
    const schedule = createRenewSchedule(plan, allReady);
    expect(renewFrame(plan, schedule, 0).entrance).toEqual(
      wallFrame(plan.entrance, 0),
    );
    expect(renewFrame(plan, schedule, 450).entrance).toEqual(
      wallFrame(plan.entrance, 0),
    );
    expect(renewFrame(plan, schedule, 2050).entrance).toEqual(
      wallFrame(plan.entrance, 0.5),
    );
    expect(renewFrame(plan, schedule, 3649.9)!.entrance).not.toBeNull();
    expect(renewFrame(plan, schedule, 3650).entrance).toBeNull();
  });

  it('每轮约 6 秒；三轮一圈，之后接着循环', () => {
    expect(ROUNDS.map((round) => round.round)).toEqual([0, 1, 2, 0, 1, 2, 0]);
    for (const round of ROUNDS) {
      expect(round.end - round.start).toBeGreaterThan(5500);
      expect(round.end - round.start).toBeLessThan(6700);
    }
    ROUNDS.slice(1).forEach((round, k) => {
      expect(round.start).toBe(ROUNDS[k]!.end);
    });
    // 图都提前到了：每一圈都一样长
    expect(ROUNDS[3]!.start - ROUNDS[0]!.start).toBeCloseTo(
      ROUNDS[6]!.start - ROUNDS[3]!.start,
      6,
    );
  });

  it('同一个时刻画出来一样：先问后问、跳着问都一样', () => {
    const times = [20_000, 4_000, 40_000, 12_345.6, 4_000, 90_000];
    const a = createRenewSchedule(plan, allReady);
    const b = createRenewSchedule(plan, allReady);
    const first = times.map((time) => renewFrame(plan, a, time));
    const second = [...times]
      .reverse()
      .map((time) => renewFrame(plan, b, time));
    expect(first).toEqual(second.reverse());
  });

  it('每一轮落定时，40 格显示的都是这一轮那一面', () => {
    const schedule = createRenewSchedule(plan, allReady);
    for (const round of ROUNDS) {
      // 「停」的那一段：墙全亮着，没在翻
      const frame = renewFrame(plan, schedule, round.start + 1);
      expect(frame.tiles.map((tile) => tile.face)).toEqual(
        TILES.map(() => round.round),
      );
      expect(
        frame.tiles.every((tile) => tile.turn === null && tile.dim === 0),
      ).toBe(true);
      expect(frame.lift).toBeNull();
      expect(frame.badge).toBeNull();
    }
  });

  it('计数块：进场时数到 40；第一次翻新以后轮数 2、3、1，第二行淡出再淡入换成另一句', () => {
    const schedule = createRenewSchedule(plan, allReady);
    const at = (time: number) => renewFrame(plan, schedule, time).counter;
    expect(at(0)).toMatchObject({
      round: 1,
      caption: { kind: 'versions', versions: 1 },
    });
    expect(at(3640).caption).toEqual({ kind: 'versions', versions: 40 });
    const wave = schedule.firstWaveAt;
    expect(wave).toBe(ROUNDS[0]!.waveAt);
    expect(at(wave - 1)).toMatchObject({
      round: 1,
      tick: 1,
      captionOpacity: 1,
    });
    expect(at(wave + 140)).toMatchObject({
      round: 2,
      caption: { kind: 'versions', versions: 40 },
    });
    expect(at(wave + 140).captionOpacity).toBeCloseTo(1 - EASE(0.5), 6);
    expect(at(wave + 420)).toMatchObject({ caption: { kind: 'rounds' } });
    expect(at(wave + 420).captionOpacity).toBeCloseTo(EASE(0.5), 6);
    expect(at(wave + 600)).toMatchObject({
      round: 2,
      tick: 1,
      caption: { kind: 'rounds' },
      captionOpacity: 1,
    });
    expect(at(ROUNDS[1]!.waveAt + 600).round).toBe(3);
    expect(at(ROUNDS[2]!.waveAt + 600).round).toBe(1);
    expect(at(ROUNDS[3]!.waveAt + 600)).toMatchObject({
      round: 2,
      caption: { kind: 'rounds' },
    });
  });
});

describe('图还没到的那一格先不翻，到了再翻', () => {
  // 第 1 轮里第 7 格要翻成第 2 轮那一面，它的图在 9000ms 才到
  const LATE = { tile: 7, face: 1, at: 9_000 };
  const nominal = firstRounds(1)[0]!;

  it('前提：按原定它早就该翻了', () => {
    expect(nominal.turnStarts[LATE.tile]!).toBeLessThan(LATE.at - 1000);
  });

  it('到之前：它一直是第 1 轮的样子、暗着，赢家一直抬着；到了才翻，后面的时刻跟着往后挪', () => {
    let arrived = false;
    const ready: FaceReady = (tile, face) =>
      tile === LATE.tile && face === LATE.face
        ? arrived
          ? LATE.at
          : undefined
        : -Infinity;
    const schedule = createRenewSchedule(plan, ready);

    const waiting = renewFrame(plan, schedule, 8_900);
    expect(waiting.tiles[LATE.tile]).toEqual({ face: 0, turn: null, dim: 1 });
    expect(waiting.lift?.amount).toBe(1);
    expect(schedule.roundAt(8_900)!.waveEnd).toBe(Infinity);
    // 别的格照常翻完了
    expect(waiting.tiles.filter((tile) => tile.face === 1)).toHaveLength(38);

    arrived = true;
    const round = schedule.roundAt(9_000)!;
    expect(round.turnStarts[LATE.tile]).toBe(LATE.at);
    expect(round.waveEnd).toBe(LATE.at + timing.turn);
    expect(round.dropAt).toBe(LATE.at + timing.turn + timing.afterWave);
    expect(
      renewFrame(plan, schedule, LATE.at + 100).tiles[LATE.tile]!.turn,
    ).not.toBeNull();
    expect(
      renewFrame(plan, schedule, LATE.at + timing.turn).tiles[LATE.tile]!.face,
    ).toBe(1);
    // 下一轮从挪过的时刻接着排
    expect(schedule.roundAt(round.end)!.start).toBe(round.end);
  });

  it('图在原定的时刻之前到了：照原定的时刻翻', () => {
    const schedule = createRenewSchedule(plan, (tile, face) =>
      tile === LATE.tile && face === LATE.face ? 5_000 : -Infinity,
    );
    expect(schedule.roundAt(7_000)!.turnStarts).toEqual(nominal.turnStarts);
  });
});

describe('写进样式的字符串', () => {
  it('变暗到底就是小样的 grayscale(.7) brightness(.5)；不暗就不写', () => {
    expect(dimFilter(1)).toBe('grayscale(0.7) brightness(0.5)');
    expect(dimFilter(0.5)).toBe('grayscale(0.35) brightness(0.75)');
    expect(dimFilter(0)).toBe('');
  });

  it('赢家抬到头：rounds.json 的位移和放大；投影是小样的 0 30px 70px', () => {
    const lift = { index: 34, winner: winners[0]!, amount: 1, shadow: 1 };
    expect(liftTransform(lift)).toBe('translate(-64px, -10px) scale(1.2)');
    expect(liftTransform({ ...lift, amount: 0 })).toBe(
      'translate(0px, 0px) scale(1)',
    );
    expect(liftShadow(1)).toBe('0 30px 70px rgba(0, 0, 0, 0.6)');
    expect(liftShadow(0)).toBe('');
  });

  it('「胜出」收着是往下 10px、缩到 0.7，出全了是原位', () => {
    expect(badgeTransform(0)).toBe('translate(-100%, 10px) scale(0.7)');
    expect(badgeTransform(1)).toBe('translate(-100%, 0px) scale(1)');
  });

  it('新数字从下面 0.45em 滑上来', () => {
    expect(tickTransform(0)).toBe('translateY(0.45em)');
    expect(tickTransform(1)).toBe('');
  });

  it('CSS 的 ease 和 cubic-bezier 算得对', () => {
    const linear = cubicBezier(0, 0, 1, 1);
    expect(linear(0.3)).toBeCloseTo(0.3, 6);
    // 浏览器里 ease 走到一半时是 0.8024
    expect(EASE(0.5)).toBeCloseTo(0.8024, 3);
    expect(EASE(0)).toBe(0);
    expect(EASE(1)).toBe(1);
    // 小样「胜出」弹出用的曲线会冲过头
    expect(cubicBezier(0.2, 1.5, 0.4, 1)(0.5)).toBeGreaterThan(1);
  });
});
