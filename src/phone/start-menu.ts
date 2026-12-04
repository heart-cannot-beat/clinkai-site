// 展开的菜单在浏览器里的接线（PhoneCorners.astro 的脚本，手机和桌面都跑）。
// 手机上整页一个的角落部件另在 start.ts，只在手机上才加载。
import { MENU_BUTTON_LABELS, MENU_DIALOG_LABEL } from '../data/menu';
import { PHONE_LAYOUT_QUERY, REDUCED_MOTION_QUERY } from '../scenes/mode';
import { createMenu, MENU_SCALE_PROPERTY, menuScale } from './menu';

// 外层就是 corners.ts 的 PHONE_CORNERS_SELECTOR。写成字面量：从 corners.ts 引会把它（和声音开关）
// 一起打进每一页都加载的这段脚本，桌面上白下载（tests/phone-menu.test.ts 会比对）
const SHELL_SELECTOR = '[data-phone-corners]';

let started = false;

export function startMenu(): void {
  if (started) return;
  const shell = document.querySelector<HTMLElement>(SHELL_SELECTOR);
  const sheet = shell?.querySelector<HTMLElement>('[data-menu-sheet]');
  const button = shell?.querySelector<HTMLButtonElement>('[data-menu-button]');
  if (!shell || !sheet || !button) return;
  started = true;
  createMenu(
    { shell, sheet, button },
    {
      labels: { ...MENU_BUTTON_LABELS, dialog: MENU_DIALOG_LABEL },
      phone: window.matchMedia(PHONE_LAYOUT_QUERY),
      reducedMotion: window.matchMedia(REDUCED_MOTION_QUERY),
    },
  );
  fitDesktopMenu(shell, sheet);
}

/**
 * 桌面的菜单当作一屏缩放（design/motion.md「展开的菜单（桌面）」）：比例按整屏那一层的大小算，
 * 记在外层上（画布、圆点、叉都读它）。那一层盖满窗口；藏着时按窗口算。
 * 打开时页面的滚动条收起来、那一层变宽，ResizeObserver 会再算一遍，画出来之前就算好了。
 */
function fitDesktopMenu(shell: HTMLElement, sheet: HTMLElement): void {
  const root = document.documentElement;
  const fit = () => {
    const width = sheet.clientWidth || root.clientWidth;
    const height = sheet.clientHeight || window.innerHeight;
    const scale = menuScale(width, height);
    if (scale > 0) shell.style.setProperty(MENU_SCALE_PROPERTY, String(scale));
  };
  fit();
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(sheet);
  window.addEventListener('resize', fit);
}
