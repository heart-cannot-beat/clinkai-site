// 手机上整页一个的角落部件和展开的菜单（P-02，src/phone/PhoneCorners.astro）放在 <body> 的最后。
// 数桌面每屏的按钮、圆点、链接时先把它拿掉：它在 768 以上不显示。
export const PHONE_CORNERS_START = '<div class="phone-corners"';

/** 页面 HTML 里拿掉手机的角落部件（从它开头到 </body>）以后的部分 */
export function withoutPhoneCorners(html: string): string {
  const start = html.indexOf(PHONE_CORNERS_START);
  if (start === -1) return html;
  const end = html.indexOf('</body>', start);
  return html.slice(0, start) + (end === -1 ? '' : html.slice(end));
}

/** 只有手机的角落部件那一段（从它开头到 </body>） */
export function phoneCornersPart(html: string): string {
  const start = html.indexOf(PHONE_CORNERS_START);
  if (start === -1) return '';
  const end = html.indexOf('</body>', start);
  return html.slice(start, end === -1 ? undefined : end);
}
