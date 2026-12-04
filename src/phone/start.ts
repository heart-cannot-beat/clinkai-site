// 手机上整页一个的角落部件在浏览器里的接线（PhoneCorners.astro 的脚本在手机上才加载这个文件）。
// 768 以上这些部件不显示，这里的东西一样都不加载、不跑：不量各屏的位置、不听滚动。
// 展开的菜单手机和桌面都有，接线在 start-menu.ts。
import { connectPhoneCorners, PHONE_CORNERS_SELECTOR } from './corners';

let started = false;

export function startPhoneCorners(): void {
  if (started) return;
  const shell = document.querySelector<HTMLElement>(PHONE_CORNERS_SELECTOR);
  if (!shell) return;
  started = true;
  connectPhoneCorners(shell);
}
