// 展开的菜单（D-12）：design/motion.md「手机版 · 展开的菜单」逐条对照。
// 用 happy-dom 搭一个和 PhoneCorners.astro 同样结构的页面；样式、过渡在浏览器里看（PR 里的截图和录屏）。
import { Window } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import { MENU_BUTTON_LABELS, MENU_DIALOG_LABEL } from '../data/menu';
import { createMenu, MENU_OPEN_ATTRIBUTE, type MediaLike } from './menu';

function fakeMedia(matches: boolean) {
  const listeners: (() => void)[] = [];
  const media = {
    matches,
    addEventListener: (_type: 'change', listener: () => void) => {
      listeners.push(listener);
    },
    set(next: boolean) {
      media.matches = next;
      for (const listener of listeners) listener();
    },
  };
  return media satisfies MediaLike;
}

function setup({ reducedMotion = false } = {}) {
  const window = new Window();
  const document = window.document;
  document.body.innerHTML = `
    <main><a href="/x" id="page-link">页面上的链接</a></main>
    <div data-phone-corners>
      <div data-menu-sheet hidden>
        <a href="/" id="logo">CLINKAI</a>
        <nav>
          <a href="/services/" id="first" data-menu-first>增长服务</a>
          <a href="/products/" id="second">我们的产品</a>
          <a href="/about/" id="third">关于我们</a>
          <a href="/contact/" id="cta">预约沟通</a>
        </nav>
        <a href="/privacy/" id="privacy">隐私说明</a>
      </div>
      <span data-phone-dot></span>
      <button type="button" class="pause-key" id="pause">暂停</button>
      <button type="button" id="menu">菜单</button>
    </div>`;
  const shell = document.querySelector(
    '[data-phone-corners]',
  ) as unknown as HTMLElement;
  const sheet = document.querySelector(
    '[data-menu-sheet]',
  ) as unknown as HTMLElement;
  const button = document.querySelector(
    '#menu',
  ) as unknown as HTMLButtonElement;
  const main = document.querySelector('main') as unknown as HTMLElement;
  const phone = fakeMedia(true);
  const waits: (() => void)[] = [];
  const menu = createMenu(
    { shell, sheet, button },
    {
      labels: { ...MENU_BUTTON_LABELS, dialog: MENU_DIALOG_LABEL },
      phone,
      reducedMotion: fakeMedia(reducedMotion),
      wait: (_ms, done) => waits.push(done),
    },
  );
  const active = () =>
    (document.activeElement as unknown as HTMLElement | null)?.id;
  const press = (key: string, shiftKey = false) => {
    const event = new window.KeyboardEvent('keydown', {
      key,
      shiftKey,
      bubbles: true,
      cancelable: true,
    });
    (document.activeElement ?? shell).dispatchEvent(event);
    return event;
  };
  return {
    window,
    document,
    shell,
    sheet,
    button,
    main,
    phone,
    menu,
    active,
    press,
    /** 淡出走完 */
    finishFade: () => waits.splice(0).forEach((done) => done()),
  };
}

describe('展开的菜单', () => {
  it('关着时：菜单藏着，按钮叫「打开菜单」、aria-expanded 是 false，外层不是对话框', () => {
    const page = setup();

    expect(page.sheet.hidden).toBe(true);
    expect(page.button.getAttribute('aria-label')).toBe('打开菜单');
    expect(page.button.getAttribute('aria-expanded')).toBe('false');
    expect(page.shell.hasAttribute('role')).toBe(false);
  });

  it('点菜单按钮打开：是对话框、名称「菜单」，按钮原地变成「关闭菜单」，焦点到第一行', () => {
    const page = setup();

    page.button.click();

    expect(page.menu.isOpen).toBe(true);
    expect(page.sheet.hidden).toBe(false);
    expect(page.shell.hasAttribute(MENU_OPEN_ATTRIBUTE)).toBe(true);
    expect(page.shell.getAttribute('role')).toBe('dialog');
    expect(page.shell.getAttribute('aria-modal')).toBe('true');
    expect(page.shell.getAttribute('aria-label')).toBe('菜单');
    expect(page.button.getAttribute('aria-label')).toBe('关闭菜单');
    expect(page.button.getAttribute('aria-expanded')).toBe('true');
    // 按钮就在对话框里面：读屏用户也能点到关闭
    expect(page.shell.contains(page.button)).toBe(true);
    expect(page.active()).toBe('first');
  });

  it('页面不能滚，页面别的部分加 inert（读屏和键盘都进不去）；关上以后都还原', () => {
    const page = setup();
    page.document.documentElement.style.overflow = 'clip';

    page.menu.open();

    expect(page.document.documentElement.style.overflow).toBe('hidden');
    expect(page.main.hasAttribute('inert')).toBe(true);
    expect(page.shell.hasAttribute('inert')).toBe(false);

    page.menu.close();

    expect(page.document.documentElement.style.overflow).toBe('clip');
    expect(page.main.hasAttribute('inert')).toBe(false);
  });

  it('原来就 inert 的部分，关上以后照旧 inert', () => {
    const page = setup();
    page.main.setAttribute('inert', '');

    page.menu.open();
    page.menu.close();

    expect(page.main.hasAttribute('inert')).toBe(true);
  });

  it('再点一下按钮关上：焦点回到菜单按钮，淡出 150ms 以后才藏起来', () => {
    const page = setup();
    page.button.click();

    page.button.click();

    expect(page.menu.isOpen).toBe(false);
    expect(page.button.getAttribute('aria-expanded')).toBe('false');
    expect(page.button.getAttribute('aria-label')).toBe('打开菜单');
    expect(page.shell.hasAttribute('role')).toBe(false);
    expect(page.active()).toBe('menu');
    expect(page.sheet.hidden).toBe(false);

    page.finishFade();

    expect(page.sheet.hidden).toBe(true);
  });

  it('「减少动态效果」下没有过渡：关上就藏起来', () => {
    const page = setup({ reducedMotion: true });
    page.menu.open();

    page.menu.close();

    expect(page.sheet.hidden).toBe(true);
  });

  it('淡出还没完又打开了：迟到的「藏起来」作废', () => {
    const page = setup();
    page.menu.open();
    page.menu.close();

    page.menu.open();
    page.finishFade();

    expect(page.sheet.hidden).toBe(false);
  });

  it('Esc 关上，焦点回到菜单按钮', () => {
    const page = setup();
    page.menu.open();

    const event = page.press('Escape');

    expect(event.defaultPrevented).toBe(true);
    expect(page.menu.isOpen).toBe(false);
    expect(page.active()).toBe('menu');
  });

  it('Tab 只在菜单里转：最后一个（关闭按钮）往后回到第一个，第一个往前到最后一个', () => {
    const page = setup();
    page.menu.open();

    // 暂停键菜单开着时藏起来（样式里 visibility: hidden），这里用 hidden 模拟
    (page.document.querySelector('#pause') as unknown as HTMLElement).hidden =
      true;
    page.button.focus();
    const forward = page.press('Tab');
    expect(forward.defaultPrevented).toBe(true);
    expect(page.active()).toBe('logo');

    const backward = page.press('Tab', true);
    expect(backward.defaultPrevented).toBe(true);
    expect(page.active()).toBe('menu');

    // 中间的照常交给浏览器
    (page.document.querySelector('#second') as unknown as HTMLElement).focus();
    expect(page.press('Tab').defaultPrevented).toBe(false);
  });

  it('关着时 Esc 和 Tab 都不管', () => {
    const page = setup();
    page.button.focus();

    expect(page.press('Tab').defaultPrevented).toBe(false);
    expect(page.press('Escape').defaultPrevented).toBe(false);
  });

  it('点菜单里任何一个链接：菜单跟着关，不拦跳转，焦点不抢回按钮', () => {
    const page = setup();
    page.menu.open();
    const link = page.document.querySelector(
      '#second',
    ) as unknown as HTMLElement;
    const onClick = vi.fn(
      (event: { defaultPrevented: boolean }) => event.defaultPrevented,
    );
    page.document.addEventListener('click', onClick);

    link.click();

    expect(page.menu.isOpen).toBe(false);
    expect(onClick).toHaveReturnedWith(false);
    expect(page.active()).not.toBe('menu');
  });

  it('窗口拉宽到 768 以上：菜单关上；桌面上点不开', () => {
    const page = setup();
    page.menu.open();

    page.phone.set(false);

    expect(page.menu.isOpen).toBe(false);
    expect(page.main.hasAttribute('inert')).toBe(false);

    page.menu.open();
    expect(page.menu.isOpen).toBe(false);
  });
});
