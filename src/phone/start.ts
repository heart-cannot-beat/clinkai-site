// 手机上整页一个的角落部件和展开的菜单在浏览器里的接线（PhoneCorners.astro 的脚本在手机上才加载这个文件）。
// 768 以上这一块不显示，这里的东西一样都不加载、不跑：不量各屏的位置、不听滚动。
import { MENU_BUTTON_LABELS, MENU_DIALOG_LABEL } from '../data/menu';
import { PHONE_LAYOUT_QUERY, REDUCED_MOTION_QUERY } from '../scenes/mode';
import { connectPhoneCorners, PHONE_CORNERS_SELECTOR } from './corners';
import { createMenu } from './menu';

let started = false;

export function startPhoneCorners(): void {
  if (started) return;
  const shell = document.querySelector<HTMLElement>(PHONE_CORNERS_SELECTOR);
  const sheet = shell?.querySelector<HTMLElement>('[data-menu-sheet]');
  const button = shell?.querySelector<HTMLButtonElement>('[data-menu-button]');
  if (!shell || !sheet || !button) return;
  started = true;
  connectPhoneCorners(shell);
  createMenu(
    { shell, sheet, button },
    {
      labels: { ...MENU_BUTTON_LABELS, dialog: MENU_DIALOG_LABEL },
      phone: window.matchMedia(PHONE_LAYOUT_QUERY),
      reducedMotion: window.matchMedia(REDUCED_MOTION_QUERY),
    },
  );
}
