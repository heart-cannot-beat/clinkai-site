import { Window } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import dotSource from '../components/SoundDot.astro?raw';
import { mountPauseKey, type Pausable } from './pause';

// 一直看得见的暂停键（#70）。各屏怎么用在各自的场景测试里；这里看按钮本身。

const LABELS = { pause: '暂停这一屏的动画', resume: '继续播放' };

function setup(
  options: { tone?: 'ink' | 'paper'; toggle?: boolean; inside?: boolean } = {},
) {
  const document = new Window().document as unknown as Document;
  document.body.innerHTML = `<div><span data-sound-dot="${options.tone ?? 'ink'}"></span>${
    options.toggle ? '<button class="sound-toggle"></button>' : ''
  }<span class="after"></span></div><section class="block"></section>`;
  const dot = document.querySelector<HTMLElement>('[data-sound-dot]')!;
  let paused = false;
  const target: Pausable = {
    get paused() {
      return paused;
    },
    pause: vi.fn(() => {
      paused = true;
    }),
    resume: vi.fn(() => {
      paused = false;
    }),
  };
  const onChange = vi.fn();
  const block = document.querySelector<HTMLElement>('.block')!;
  const unmount = mountPauseKey(dot, target, LABELS, {
    onChange,
    inside: options.inside ? block : undefined,
  });
  const key = () =>
    document.querySelector<HTMLButtonElement>('button.pause-key');
  return { document, dot, target, onChange, unmount, key };
}

describe('暂停键（#70）', () => {
  it('放在圆点右边；声音开关在的话放在它后面', () => {
    expect(
      setup().key()!.previousElementSibling?.hasAttribute('data-sound-dot'),
    ).toBe(true);
    expect(
      setup({ toggle: true }).key()!.previousElementSibling?.className,
    ).toBe('sound-toggle');
  });

  it('圆点右边放不下的那一屏：放进给的那一块里，贴着它的右上角', () => {
    const key = setup({ inside: true }).key()!;

    expect(key.parentElement?.className).toBe('block');
    expect(key.dataset.place).toBe('inside');
    expect(dotSource).toMatch(
      /\.pause-key\[data-place='inside'\] \{[^}]*right: 6px;[^}]*top: 6px;/,
    );
  });

  it('是一个按钮：名称和鼠标提示是同一句，图标对读屏隐藏', () => {
    const key = setup().key()!;

    expect(key.type).toBe('button');
    expect(key.getAttribute('aria-label')).toBe(LABELS.pause);
    expect(key.title).toBe(LABELS.pause);
    expect(key.textContent).toBe('');
    expect(
      key.querySelector('.pause-key-mark')!.getAttribute('aria-hidden'),
    ).toBe('true');
  });

  it('和圆点同色：深色底那几屏是纸色', () => {
    expect(setup().key()!.dataset.tone).toBe('ink');
    expect(setup({ tone: 'paper' }).key()!.dataset.tone).toBe('paper');
  });

  it('按下停住、名称和图标换成「继续」；再按接着走；每次按下以后通知一下', () => {
    const page = setup();
    const key = page.key()!;

    expect(key.dataset.state).toBe('playing');
    key.click();
    expect(page.target.pause).toHaveBeenCalledTimes(1);
    expect(key.dataset.state).toBe('paused');
    expect(key.getAttribute('aria-label')).toBe(LABELS.resume);
    expect(key.title).toBe(LABELS.resume);

    key.click();
    expect(page.target.resume).toHaveBeenCalledTimes(1);
    expect(key.dataset.state).toBe('playing');
    expect(key.getAttribute('aria-label')).toBe(LABELS.pause);
    expect(page.onChange).toHaveBeenCalledTimes(2);
  });

  it('拿掉以后页面和放进来之前一样', () => {
    const page = setup();
    page.unmount();

    expect(page.key()).toBeNull();
    expect(page.dot.nextElementSibling?.className).toBe('after');
  });

  it('样式：一直看得见、点得到，可点的范围 44×44，在圆点右边隔 44px', () => {
    const rule = /\.pause-key \{([^}]*)\}/.exec(dotSource)?.[1] ?? '';

    expect(rule).not.toBe('');
    expect(rule).not.toMatch(/opacity: 0/);
    expect(rule).not.toMatch(/pointer-events: none/);
    expect(rule).toMatch(/width: var\(--tap-min\)/);
    expect(rule).toMatch(/height: var\(--tap-min\)/);
    expect(rule).toMatch(
      /left: calc\(var\(--page-margin\) \+ 5px \+ var\(--tap-min\) \/ 2\)/,
    );
  });
});
