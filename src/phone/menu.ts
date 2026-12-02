// 展开的菜单（D-12，P-02）。画面在 design/screens-mobile/menu.html，规则照 design/motion.md「手机版 · 展开的菜单」：
// - 点右下角的菜单按钮打开：整屏纸色盖住页面，页面不能滚；按钮原地变成关闭（叉），
//   名称换成「关闭菜单」，aria-expanded 跟着变。
// - 打开：淡入 200ms，三行导航和下面的按钮依次往上 8px 淡入，每个隔 40ms；关闭：淡出 150ms。
//   「减少动态效果」下没有过渡（样式在 PhoneCorners.astro）。
// - 是一个对话框（role="dialog"、aria-modal="true"、名称「菜单」）：打开后焦点到第一行，Tab 只在菜单里转，
//   Esc 关闭，关闭后焦点回到菜单按钮。点任何一个链接就跳过去，菜单跟着关。
//
// 「按钮原地变成关闭」：菜单按钮和菜单内容放在同一个外层里，打开时外层才是对话框。
// 这样关闭按钮就是同一个按钮、在对话框里面，读屏用户也能点到；页面别的部分加 inert，读屏和键盘都进不去。
// 只在手机上（767 以下）有：窗口拉宽到 768 以上时菜单跟着关（桌面的菜单按钮这一单不接）。
// 这个文件不直接碰全局的 window，方便测试。

export interface MenuLabels {
  /** 菜单按钮没展开时的名称 */
  open: string;
  /** 展开以后的名称 */
  close: string;
  /** 对话框的名称 */
  dialog: string;
}

export interface MenuParts {
  /** 外层：打开时它是对话框。必须是 <body> 的直接子元素（打开时页面别的部分加 inert） */
  shell: HTMLElement;
  /** 整屏的那一层（里面是标志、导航、联系方式、隐私说明）。关着时 hidden */
  sheet: HTMLElement;
  /** 菜单按钮 */
  button: HTMLButtonElement;
}

/** 媒体查询的那一点：测试里换成假的 */
export interface MediaLike {
  readonly matches: boolean;
  addEventListener?(type: 'change', listener: () => void): void;
}

export interface MenuOptions {
  labels: MenuLabels;
  /** 手机的排法（767 以下）。不命中时菜单关上 */
  phone: MediaLike;
  /** 「减少动态效果」：命中时开关不等过渡 */
  reducedMotion: MediaLike;
  /** 关上时等淡出多久再藏起来（毫秒） */
  closeMs?: number;
  /** 等一会儿：测试里换成假的 */
  wait?(ms: number, done: () => void): void;
}

export interface Menu {
  readonly isOpen: boolean;
  open(): void;
  /** focus：关上以后焦点要不要回到菜单按钮（默认要） */
  close(options?: { focus?: boolean }): void;
}

/** 打开时记在外层上：样式靠它淡入，圆点旁边的暂停键、声音开关也靠它藏起来 */
export const MENU_OPEN_ATTRIBUTE = 'data-menu-open';

/** 淡出的时长（design/motion.md） */
export const MENU_CLOSE_MS = 150;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** 外层里现在能用 Tab 走到的东西：藏起来的不算 */
function focusables(shell: HTMLElement): HTMLElement[] {
  return [...shell.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      !element.closest('[hidden]') &&
      !element.closest('[inert]') &&
      element.getAttribute('aria-hidden') !== 'true' &&
      element.dataset.menuSkip === undefined,
  );
}

export function createMenu(parts: MenuParts, options: MenuOptions): Menu {
  const { shell, sheet, button } = parts;
  const { labels } = options;
  const document = shell.ownerDocument;
  const root = document.documentElement;
  const wait =
    options.wait ??
    ((ms: number, done: () => void) => {
      document.defaultView?.setTimeout(done, ms);
    });
  const closeMs = options.closeMs ?? MENU_CLOSE_MS;

  let open = false;
  // 每次开关换一个号：淡出还没完又打开了，迟到的「藏起来」作废
  let turn = 0;
  // 打开时加上 inert 的那些元素，关上时只拿掉这些（原来就 inert 的不动）
  let madeInert: HTMLElement[] = [];
  let overflow = '';

  const show = () => {
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.setAttribute('aria-label', open ? labels.close : labels.open);
    if (open) {
      shell.setAttribute('role', 'dialog');
      shell.setAttribute('aria-modal', 'true');
      shell.setAttribute('aria-label', labels.dialog);
    } else {
      shell.removeAttribute('role');
      shell.removeAttribute('aria-modal');
      shell.removeAttribute('aria-label');
    }
  };

  const lockPage = () => {
    overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    madeInert = [];
    for (const child of [...document.body.children] as HTMLElement[]) {
      if (child === shell) continue;
      if (child.inert || child.hasAttribute('inert')) continue;
      child.inert = true;
      child.setAttribute('inert', '');
      madeInert.push(child);
    }
  };

  const unlockPage = () => {
    root.style.overflow = overflow;
    for (const element of madeInert) {
      element.inert = false;
      element.removeAttribute('inert');
    }
    madeInert = [];
  };

  const menu: Menu = {
    get isOpen() {
      return open;
    },
    open() {
      if (open || !options.phone.matches) return;
      open = true;
      turn += 1;
      sheet.hidden = false;
      // 先排一遍再加打开的标记，淡入的过渡才会从头走
      void sheet.offsetHeight;
      shell.setAttribute(MENU_OPEN_ATTRIBUTE, '');
      show();
      lockPage();
      // 打开后焦点到第一行
      const first = sheet.querySelector<HTMLElement>('[data-menu-first]');
      (first ?? focusables(shell)[0])?.focus();
    },
    close({ focus = true } = {}) {
      if (!open) return;
      open = false;
      const mine = ++turn;
      shell.removeAttribute(MENU_OPEN_ATTRIBUTE);
      show();
      unlockPage();
      if (focus) button.focus();
      const hide = () => {
        if (mine === turn) sheet.hidden = true;
      };
      if (options.reducedMotion.matches || closeMs <= 0) hide();
      else wait(closeMs, hide);
    },
  };

  show();

  button.addEventListener('click', () => {
    if (open) menu.close();
    else menu.open();
  });

  shell.addEventListener('keydown', (event) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      menu.close();
      return;
    }
    if (event.key !== 'Tab') return;
    // 焦点只在菜单里转：到了最后一个再往后回到第一个，反过来也一样
    const list = focusables(shell);
    if (list.length === 0) return;
    const first = list[0]!;
    const last = list[list.length - 1]!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !shell.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (
      !event.shiftKey &&
      (active === last || !shell.contains(active))
    ) {
      event.preventDefault();
      first.focus();
    }
  });

  // 点任何一个链接就跳过去，菜单跟着关（不拦跳转）
  sheet.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    if (target?.closest('a[href]')) menu.close({ focus: false });
  });

  // 窗口拉宽到桌面：菜单按钮不在了，菜单跟着关
  options.phone.addEventListener?.('change', () => {
    if (!options.phone.matches) menu.close({ focus: false });
  });

  return menu;
}
