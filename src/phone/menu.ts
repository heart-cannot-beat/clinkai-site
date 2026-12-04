// 展开的菜单（D-12，P-02；桌面 D-12b，#108）。画面：手机 design/screens-mobile/menu.html，桌面 design/screens/menu.html；
// 规则照 design/motion.md「手机版 · 展开的菜单」和「展开的菜单（桌面）」，桌面和手机是同一个菜单、同样的行为：
// - 点右下角的菜单按钮打开：整屏白色盖住页面，页面不能滚；手机上按钮原地变成关闭（叉），
//   名称换成「关闭菜单」，aria-expanded 跟着变。
// - 打开：淡入 200ms，四行导航和下面的按钮依次往上淡入（手机 8px，桌面 12px），每个隔 40ms；关闭：淡出 150ms。
//   「减少动态效果」下没有过渡（样式在 PhoneCorners.astro）。
// - 是一个对话框（role="dialog"、aria-modal="true"、名称「菜单」）：打开后焦点到第一行，Tab 只在菜单里转，
//   Esc 关闭，关闭后焦点回到菜单按钮。点任何一个链接就跳过去，菜单跟着关。
// - 「首页」和标志都回首页首屏；在首页打开菜单时点它们，不重新载入页面：菜单关上、滚回首屏。
//
// 「按钮原地变成关闭」：菜单按钮和菜单内容放在同一个外层里，打开时外层才是对话框。
// 这样关闭按钮就是同一个按钮、在对话框里面，读屏用户也能点到；页面别的部分加 inert，读屏和键盘都进不去。
// 桌面上每一屏右下角有自己的菜单按钮（MenuButton.astro，带 data-menu-opener），在外层外面：
// 点了一样打开；外层里的那个按钮这时在菜单画布的右下角露出来当关闭的叉（不追着刚才点的那个按钮），
// 关上以后焦点回到点的那一个。窗口在手机和桌面两种排法之间换时，菜单跟着关。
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
  /** 外层里的菜单按钮：手机上一直在，桌面上菜单开着时当关闭 */
  button: HTMLButtonElement;
}

/** 媒体查询的那一点：测试里换成假的 */
export interface MediaLike {
  readonly matches: boolean;
  addEventListener?(type: 'change', listener: () => void): void;
}

export interface MenuOptions {
  labels: MenuLabels;
  /** 手机的排法（767 以下）。在手机和桌面之间换了时菜单关上 */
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
  /** from：点的是哪个按钮，关上以后焦点回到它（默认外层里的菜单按钮） */
  open(options?: { from?: HTMLElement }): void;
  /** focus：关上以后焦点要不要回到菜单按钮（默认要） */
  close(options?: { focus?: boolean }): void;
}

/** 打开时记在外层上：样式靠它淡入，圆点旁边的暂停键、声音开关也靠它藏起来 */
export const MENU_OPEN_ATTRIBUTE = 'data-menu-open';

/** 页面上别的菜单按钮（桌面每屏右下角那个，MenuButton.astro） */
export const MENU_OPENER_SELECTOR = '[data-menu-opener]';

/** 淡出的时长（design/motion.md） */
export const MENU_CLOSE_MS = 150;

/** 首页的地址：在首页点指到它的链接（「首页」那一行、标志），菜单关上、滚回首屏，不重新载入 */
export const MENU_HOME_PATH = '/';

/** 桌面的菜单是一张 1440×900 的画布（design/screens/menu.html） */
export const MENU_CANVAS = { width: 1440, height: 900 } as const;

/** 桌面菜单画布的缩放比例记在外层上的这个变量里（PhoneCorners.astro 的样式读它） */
export const MENU_SCALE_PROPERTY = '--menu-scale';

/**
 * 桌面菜单画布的缩放比例：照 design/motion.md「屏幕不是 16:10 时」，按「放得下」的比例，
 * 「宽 ÷ 1440」和「高 ÷ 900」里小的那个。和动效模式下每一屏的画布（src/scenes/boot.ts）同一个算法，
 * 所以菜单里的标志和叉正好落在底下那一屏的标志和菜单按钮上。
 */
export function menuScale(width: number, height: number): number {
  return Math.min(width / MENU_CANVAS.width, height / MENU_CANVAS.height);
}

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
  // 关上以后焦点回到哪个按钮
  let returnTo: HTMLElement = button;

  const show = () => {
    const expanded = open ? 'true' : 'false';
    button.setAttribute('aria-expanded', expanded);
    button.setAttribute('aria-label', open ? labels.close : labels.open);
    for (const opener of document.querySelectorAll(MENU_OPENER_SELECTOR)) {
      opener.setAttribute('aria-expanded', expanded);
    }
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
    open({ from } = {}) {
      if (open) return;
      open = true;
      turn += 1;
      returnTo = from ?? button;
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
      if (focus) returnTo.focus();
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

  // 桌面每屏右下角的菜单按钮：在页面上听，首页四屏的按钮（和以后加的）都管得到
  document.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const opener = target?.closest?.<HTMLElement>(MENU_OPENER_SELECTOR);
    if (opener) menu.open({ from: opener });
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

  // 点任何一个链接就跳过去，菜单跟着关（不拦跳转）。
  // 只有一种例外：已经在首页时点「首页」或标志，不重新载入，菜单关上、滚回首屏
  sheet.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const link = target?.closest<HTMLAnchorElement>('a[href]');
    if (!link) return;
    const view = document.defaultView;
    const home =
      link.getAttribute('href') === MENU_HOME_PATH &&
      view?.location.pathname === MENU_HOME_PATH;
    if (!home) {
      menu.close({ focus: false });
      return;
    }
    event.preventDefault();
    menu.close({ focus: false });
    view.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  });

  // 窗口在手机和桌面之间换了排法：按钮换了一个、菜单的版式也换了，菜单跟着关
  options.phone.addEventListener?.('change', () => {
    menu.close({ focus: false });
  });

  return menu;
}
