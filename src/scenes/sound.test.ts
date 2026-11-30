import { Window } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import { createSound, mountSoundToggle } from './sound';

// 声音（M-02）：默认关；没点开关之前不创建音频上下文；开着才响；各屏的圆点是同一个开关。
// 真的出声要在浏览器里听（PR 里说明了怎么试）。这里用一个假的音频上下文，只记下建了哪些节点。

class FakeParam {
  value = 0;
  setValueAtTime() {}
  exponentialRampToValueAtTime() {}
}

class FakeNode {
  connect() {}
}

class FakeContext {
  state: AudioContextState = 'suspended';
  currentTime = 0;
  sampleRate = 48000;
  destination = new FakeNode();
  oscillators = 0;
  noises = 0;
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  createGain() {
    return Object.assign(new FakeNode(), { gain: new FakeParam() });
  }
  createDynamicsCompressor() {
    return new FakeNode();
  }
  createOscillator() {
    this.oscillators++;
    return Object.assign(new FakeNode(), {
      type: '',
      frequency: new FakeParam(),
      start() {},
      stop() {},
    });
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() {
    this.noises++;
    return Object.assign(new FakeNode(), { buffer: null, start() {} });
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), {
      type: '',
      frequency: new FakeParam(),
    });
  }
}

function setup() {
  const contexts: FakeContext[] = [];
  const createContext = vi.fn(() => {
    const context = new FakeContext();
    contexts.push(context);
    return context as unknown as AudioContext;
  });
  return {
    sound: createSound(createContext, () => 0.5),
    createContext,
    contexts,
  };
}

describe('声音', () => {
  it('默认关着，也没有创建音频上下文', () => {
    const { sound, createContext } = setup();

    expect(sound.on).toBe(false);
    sound.clink();
    expect(createContext).not.toHaveBeenCalled();
  });

  it('打开时才创建音频上下文（只建一次），浏览器挂起的要恢复', async () => {
    const { sound, createContext, contexts } = setup();

    expect(await sound.set(true)).toBe(true);
    await sound.set(false);
    await sound.set(true);

    expect(createContext).toHaveBeenCalledTimes(1);
    expect(contexts[0]!.resume).toHaveBeenCalled();
  });

  it('开着时一声是四个泛音加一下碰撞的噪声；关上以后不响', async () => {
    const { sound, contexts } = setup();
    await sound.set(true);
    const context = contexts[0]!;

    sound.clink(1.5, 0.4);
    expect(context.oscillators).toBe(4);
    expect(context.noises).toBe(1);

    await sound.set(false);
    sound.clink();
    expect(context.oscillators).toBe(4);
  });

  it('浏览器不支持（建不出音频上下文）：保持关着', async () => {
    const sound = createSound(() => {
      throw new Error('不支持');
    });
    const seen: boolean[] = [];
    sound.subscribe((on) => seen.push(on));

    expect(await sound.set(true)).toBe(false);
    expect(sound.on).toBe(false);
    expect(seen).toEqual([]);
  });

  it('开关变了才通知，取消以后不再通知', async () => {
    const { sound } = setup();
    const seen: boolean[] = [];
    const stop = sound.subscribe((on) => seen.push(on));

    await sound.set(true);
    await sound.set(true);
    await sound.set(false);
    stop();
    await sound.set(true);

    expect(seen).toEqual([true, false]);
  });
});

describe('左下角的开关', () => {
  const DOT =
    '<span class="sound-dot ink" data-sound-dot="ink" aria-hidden="true"></span>';

  function page(dots = 1) {
    const document = new Window().document;
    document.body.innerHTML = Array.from({ length: dots }, () => DOT).join('');
    return document as unknown as Document;
  }

  const click = (button: Element) =>
    button.dispatchEvent(
      new button.ownerDocument.defaultView!.MouseEvent('click'),
    );
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('圆点旁边放一个按钮：有无障碍名称，默认没按下；原来的圆点藏起来', () => {
    const document = page();
    const dot = document.querySelector<HTMLElement>('[data-sound-dot]')!;
    mountSoundToggle(dot, setup().sound, '开启声音');
    const button = document.querySelector('button')!;

    expect(button.getAttribute('aria-label')).toBe('开启声音');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('type')).toBe('button');
    expect(dot.hidden).toBe(true);
    expect(dot.nextElementSibling).toBe(button);
  });

  it('点一下打开、响一声，再点一下关上', async () => {
    const document = page();
    const { sound, contexts } = setup();
    mountSoundToggle(
      document.querySelector('[data-sound-dot]')!,
      sound,
      '开启声音',
    );
    const button = document.querySelector('button')!;

    click(button);
    await settle();
    expect(sound.on).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(contexts[0]!.oscillators).toBe(4);

    click(button);
    await settle();
    expect(sound.on).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('几个圆点是同一个开关：点了一个，所有按钮一起变', async () => {
    const document = page(2);
    const { sound } = setup();
    for (const dot of document.querySelectorAll<HTMLElement>(
      '[data-sound-dot]',
    )) {
      mountSoundToggle(dot, sound, '开启声音');
    }
    const [first, second] = document.querySelectorAll('button');

    click(first!);
    await settle();

    expect(second!.getAttribute('aria-pressed')).toBe('true');
  });

  it('深色底上的圆点，按钮记着纸色', () => {
    const document = page();
    const dot = document.querySelector<HTMLElement>('[data-sound-dot]')!;
    dot.dataset.soundDot = 'paper';
    mountSoundToggle(dot, setup().sound, '开启声音');

    expect(document.querySelector('button')!.dataset.tone).toBe('paper');
  });

  it('拿掉以后和原来一模一样，开关再变也不碰它', async () => {
    const document = page();
    const before = document.body.innerHTML;
    const { sound } = setup();
    const unmount = mountSoundToggle(
      document.querySelector('[data-sound-dot]')!,
      sound,
      '开启声音',
    );

    unmount();
    await sound.set(true);

    expect(document.body.innerHTML).toBe(before);
  });
});
