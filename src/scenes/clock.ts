// 按时间自己播的场景用的钟（W-01，#54 加；第一个用它的是首页第 2 屏「版本墙：自己翻新」，
// 产品页第 2、3 屏也用它，#56）。
// design/motion.md「通用规则」：这种屏不把时间线绑到滚动进度，进了视口以后照自己的钟播。
//
// - 固定层有六成进了视口时开始走（START_RATIO），之前一直是 0。
// - 只在看得见时走：不在视口里、页面不可见（切到别的标签页）、按了暂停，时间都停住；
//   回来时从停住的地方接着走，不跳一截。两帧之间最多算 MAX_STEP 毫秒，卡顿一下也不会跳。
// - 时间只在这里往前走，画面由场景模块按时间算（同一个时刻画出来一样）。
// 这个文件不直接碰 window，浏览器里的东西从 ClockEnvironment 传进来，方便测试。

/** 固定层进了视口多少才开始走 */
export const START_RATIO = 0.6;
/** 两帧之间最多算多少毫秒（小样里的 Math.min(now - last, 50)） */
export const MAX_STEP = 50;

/** 浏览器里的几样东西，测试时换成假的 */
export interface ClockEnvironment {
  requestFrame(callback: (now: number) => void): number;
  cancelFrame(handle: number): void;
  /**
   * 目标进出视口、露出的比例跨过 thresholds 里的某一档时通知露出了几成（0 到 1，不在视口里是 0）；
   * 返回停止观察的函数
   */
  watchViewport(
    target: Element,
    thresholds: number[],
    onChange: (ratio: number) => void,
  ): () => void;
  /** 页面切到后台、切回来时通知；返回停止观察的函数 */
  watchPage(onChange: (visible: boolean) => void): () => void;
  pageVisible(): boolean;
}

export function browserClockEnvironment(
  window: Window & typeof globalThis,
): ClockEnvironment {
  const { document } = window;
  return {
    requestFrame: (callback) => window.requestAnimationFrame(callback),
    cancelFrame: (handle) => window.cancelAnimationFrame(handle),
    watchViewport(target, thresholds, onChange) {
      // 很老的浏览器没有 IntersectionObserver：当它一直整个在视口里
      if (typeof window.IntersectionObserver !== 'function') {
        onChange(1);
        return () => {};
      }
      const observer = new window.IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (entry)
            onChange(entry.isIntersecting ? entry.intersectionRatio : 0);
        },
        { threshold: thresholds },
      );
      observer.observe(target);
      return () => observer.disconnect();
    },
    watchPage(onChange) {
      const listener = () => onChange(document.visibilityState === 'visible');
      document.addEventListener('visibilitychange', listener);
      return () => document.removeEventListener('visibilitychange', listener);
    },
    pageVisible: () => document.visibilityState === 'visible',
  };
}

export interface SceneClock {
  /** 这一屏自己的时间（毫秒）：开始走之前是 0 */
  readonly time: number;
  /** 已经开始走了（固定层六成进过视口） */
  readonly started: boolean;
  /** 按了暂停 */
  readonly paused: boolean;
  /**
   * 现在在走：开始了、在视口里、页面可见、没按暂停。
   * 产品页第 2 屏用它判断「暂停时用手转」要不要自己推时间（#56）
   */
  readonly running: boolean;
  /** 每走一帧调用一次；登记时先按当前时间调用一次 */
  onFrame(render: (time: number) => void): void;
  /** 开始走的那一刻调用（只有一次）；已经开始了就马上调用 */
  onStart(callback: () => void): void;
  /**
   * 走、停换了的时候调用（running 变了），参数是现在在不在走。
   * 在播的视频跟着这一屏的时间停、接着播（产品页第 3 屏 @meili.mornings 的视频，#78）
   */
  onRunChange(callback: (running: boolean) => void): void;
  pause(): void;
  resume(): void;
  /** 停掉，不再调用登记的函数 */
  destroy(): void;
}

export function createSceneClock(
  target: Element,
  environment: ClockEnvironment,
): SceneClock {
  let time = 0;
  let started = false;
  let paused = false;
  let inView = false;
  let pageVisible = environment.pageVisible();
  let destroyed = false;

  const renders: ((time: number) => void)[] = [];
  const starts: (() => void)[] = [];
  const runChanges: ((running: boolean) => void)[] = [];

  let running = false;
  let handle = 0;
  let last: number | null = null;

  const draw = () => {
    for (const render of renders) render(time);
  };

  const tick = (now: number) => {
    if (!running) return;
    const step =
      last === null ? 0 : Math.min(MAX_STEP, Math.max(0, now - last));
    last = now;
    time += step;
    draw();
    handle = environment.requestFrame(tick);
  };

  const update = () => {
    const live = !destroyed && started && inView && pageVisible && !paused;
    if (live === running) return;
    running = live;
    if (live) {
      last = null;
      handle = environment.requestFrame(tick);
    } else {
      environment.cancelFrame(handle);
    }
    for (const callback of runChanges) callback(live);
  };

  const stopWatchingViewport = environment.watchViewport(
    target,
    [0, START_RATIO],
    (ratio) => {
      inView = ratio > 0;
      if (!started && ratio >= START_RATIO) {
        started = true;
        for (const callback of starts.splice(0)) callback();
      }
      update();
    },
  );
  const stopWatchingPage = environment.watchPage((visible) => {
    pageVisible = visible;
    update();
  });

  return {
    get time() {
      return time;
    },
    get started() {
      return started;
    },
    get paused() {
      return paused;
    },
    get running() {
      return running;
    },
    onFrame(render) {
      renders.push(render);
      render(time);
    },
    onStart(callback) {
      if (started) callback();
      else starts.push(callback);
    },
    onRunChange(callback) {
      runChanges.push(callback);
    },
    pause() {
      paused = true;
      update();
    },
    resume() {
      paused = false;
      update();
    },
    destroy() {
      destroyed = true;
      update();
      stopWatchingViewport();
      stopWatchingPage();
      renders.length = 0;
      starts.length = 0;
      runChanges.length = 0;
    },
  };
}
