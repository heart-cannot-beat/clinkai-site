// 声音（M-02）：代码合成的「叮」，照小样 design/motion/hero-prototype/index.html 里的 initAudio、clink。
// 默认关，用户点了左下角圆点才开；没点开之前不创建音频上下文。开没开只在这一次访问里有效，不存。
// 全站一个开关：各屏的圆点都绑到同一个 sound 上（首屏在 M-02 接，其余几屏在 M-10 接），
// 点了哪一个，所有圆点一起变。滚到某个进度响一声的写法是 cueOnScroll（M-10：第 4、6 屏的句号落定）。
// 只有场景模块引它，所以只在动效模式下加载；静态帧下没有声音，也没有可点的开关。

export interface Sound {
  /** 现在开着没有 */
  readonly on: boolean;
  /**
   * 打开或关上。打开要在用户点击的那一下里调用（浏览器只在这时候允许出声）。
   * 打不开（浏览器不支持、被拒绝）时保持关着。返回最后是不是开着。
   */
  set(on: boolean): Promise<boolean>;
  /**
   * 响一声「叮」。pitch 是音高的倍数（1 是 1568Hz），volume 0 到 1，delay 是晚几秒响。
   * 关着时什么都不做。
   */
  clink(pitch?: number, volume?: number, delay?: number): void;
  /** 开关变了时通知。返回取消的函数 */
  subscribe(listener: (on: boolean) => void): () => void;
}

/** 玻璃的几个泛音：频率倍数和音量 */
const PARTIALS = [
  [1, 1],
  [2.76, 0.45],
  [5.4, 0.22],
  [8.93, 0.1],
] as const;

const BASE_FREQUENCY = 1568;

/**
 * 句号落下的那一声（M-10）。句号就是标志里的那个点：照首屏小样里品牌圆点落到板上时的 clink(.5, .55)，
 * 比板落位那几声低一个八度。第 4、6 屏的句号落定都用这一声。
 */
export const DOT_CLINK = { pitch: 0.5, volume: 0.55 } as const;

/**
 * createContext 只在第一次打开时调用一次。测试里换成假的，页面上用 sound。
 * random 用来给每一声加一点点走音和碰撞的噪声，和小样一样。
 */
export function createSound(
  createContext: () => AudioContext,
  random: () => number = Math.random,
): Sound {
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let on = false;
  const listeners = new Set<(on: boolean) => void>();

  const change = (next: boolean) => {
    if (on === next) return;
    on = next;
    for (const listener of listeners) listener(on);
  };

  function audio(): AudioContext {
    if (!context) {
      const created = createContext();
      const gain = created.createGain();
      gain.gain.value = 0.45;
      const compressor = created.createDynamicsCompressor();
      gain.connect(compressor);
      compressor.connect(created.destination);
      context = created;
      master = gain;
    }
    return context;
  }

  function strike(
    ctx: AudioContext,
    out: GainNode,
    pitch: number,
    volume: number,
    delay: number,
  ) {
    const start = ctx.currentTime + delay;
    const base = BASE_FREQUENCY * pitch;
    for (const [ratio, level] of PARTIALS) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value =
        base * ratio * (1 + (random() - 0.5) * 0.006);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume * level, start + 0.004);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        start + 1.1 / Math.pow(ratio, 0.35),
      );
      oscillator.connect(gain);
      gain.connect(out);
      oscillator.start(start);
      oscillator.stop(start + 1.3);
    }

    // 碰撞那一下的「嗒」：18 毫秒的噪声，只留高频
    const length = Math.floor(0.018 * ctx.sampleRate);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (random() * 2 - 1) * Math.pow(1 - i / length, 4);
    }
    const noise = ctx.createBufferSource();
    const highpass = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();
    highpass.type = 'highpass';
    highpass.frequency.value = 3500;
    noiseGain.gain.value = volume * 0.3;
    noise.buffer = buffer;
    noise.connect(highpass);
    highpass.connect(noiseGain);
    noiseGain.connect(out);
    noise.start(start);
  }

  return {
    get on() {
      return on;
    },

    async set(next) {
      if (!next) {
        change(false);
        return false;
      }
      if (on) return true;
      try {
        const ctx = audio();
        change(true);
        if (ctx.state === 'suspended') await ctx.resume();
        return on;
      } catch {
        change(false);
        return false;
      }
    },

    clink(pitch = 1, volume = 0.5, delay = 0) {
      if (!on || !context || !master) return;
      strike(context, master, pitch, volume, delay);
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

type AudioWindow = typeof globalThis & {
  webkitAudioContext?: typeof AudioContext;
};

/** 全站共用的那一个。音频上下文要等用户第一次打开声音时才创建 */
export const sound: Sound = createSound(() => {
  const scope = globalThis as AudioWindow;
  const AudioContextClass = scope.AudioContext ?? scope.webkitAudioContext;
  if (!AudioContextClass) throw new Error('这个浏览器不支持 Web Audio');
  return new AudioContextClass();
});

export interface SoundToggleOptions {
  /**
   * 同一页里重复出现的那几个（首页首屏以外的几屏）：鼠标点得到，但对读屏软件隐藏、不进 Tab 顺序，
   * 和那几屏的菜单按钮（MenuButton 的 decorative）一样。键盘和读屏用首屏那一个，状态是同一个。
   */
  decorative?: boolean;
}

/**
 * 把左下角的圆点（SoundDot.astro，带 data-sound-dot）换成真的开关：
 * 在它旁边放一个按钮，样子还是那个圆点，可点的范围是 44×44；原来的圆点先藏起来。
 * 按钮有无障碍名称和按下状态（aria-pressed）。返回的函数把按钮拿掉、圆点放回来。
 */
export function mountSoundToggle(
  dot: HTMLElement,
  target: Sound,
  label: string,
  { decorative = false }: SoundToggleOptions = {},
): () => void {
  const button = dot.ownerDocument.createElement('button');
  button.type = 'button';
  button.className = 'sound-toggle';
  button.dataset.tone = dot.dataset.soundDot === 'paper' ? 'paper' : 'ink';
  button.setAttribute('aria-label', label);
  if (decorative) {
    button.setAttribute('aria-hidden', 'true');
    button.tabIndex = -1;
  }
  const mark = dot.ownerDocument.createElement('span');
  mark.className = 'sound-toggle-dot';
  mark.setAttribute('aria-hidden', 'true');
  button.append(mark);

  const show = (on: boolean) =>
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  show(target.on);
  const unsubscribe = target.subscribe(show);

  // 打开的那一下响一声，让人知道声音开了
  button.addEventListener('click', () => {
    void target.set(!target.on).then((on) => {
      if (on) target.clink(1, 0.5);
    });
  });

  dot.after(button);
  dot.hidden = true;

  return () => {
    unsubscribe();
    button.remove();
    dot.hidden = false;
  };
}

export interface ScrollCue {
  /** 往下滚过这个进度时响 */
  at: number;
  /** 响过以后，要往回退到这个进度以前（小于它），下一次往下滚过 at 才再响 */
  rearm: number;
  /** 传给 clink 的音高倍数和音量 */
  pitch: number;
  volume: number;
}

/**
 * 滚到某个进度响一声。返回的函数放进场景的 onProgress，进度每变一次调一次。
 * - 往下滚过 at 的那一下响一声；往回滚不响。
 * - 响过以后要往回退到 rearm 以前，下一次往下滚过 at 才再响：同一次经过、在 at 附近来回抖，不重复响。
 * - 第一次调用只记下从哪里开始，不响：场景建好时已经在 at 后面，不算滚过。
 * - onScreen() 说这一屏此刻不在屏幕上时不响：一下跳过了整屏（按 End、点链接），看不到那一下。
 *   只在声音开着、正好滚过 at 的那一下才问它。
 * - 声音关着时什么都不做，也不创建音频上下文（clink 本来就是这样）。
 */
export function cueOnScroll(
  target: Sound,
  cue: ScrollCue,
  onScreen: () => boolean,
): (progress: number) => void {
  let armed: boolean | undefined;
  return (progress) => {
    if (armed === undefined) {
      armed = progress < cue.at;
      return;
    }
    if (!armed) {
      if (progress < cue.rearm) armed = true;
      return;
    }
    if (progress < cue.at) return;
    armed = false;
    if (target.on && onScreen()) target.clink(cue.pitch, cue.volume);
  };
}

/** 这个元素此刻有没有露在窗口里（哪怕一点）。场景的固定层滚出窗口以后就是 false */
export function inViewport(element: HTMLElement): boolean {
  const view = element.ownerDocument.defaultView;
  if (!view) return false;
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > 0 && top < view.innerHeight;
}
