import { Window } from 'happy-dom';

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

/**
 * 每屏有桌面、手机两份（P-02，src/home/Screen.astro）：画布里带 data-phone="only" 的只在手机上显示，
 * 不带 data-phone 的只在桌面上显示，data-phone="both" 的两边都显示。
 * 这两个函数把一段 HTML（一屏，或者一整页的 <body>）分成「桌面上画出来的」和「手机上画出来的」。
 * 走一遍 DOM，所以属性的写法会被规范化（布尔属性变成 attr=""）。
 */
function parse(html: string) {
  const window = new Window();
  const document = window.document;
  const page = /<html\b/i.test(html);
  if (page) {
    document.write(html);
  } else {
    document.body.innerHTML = html;
  }
  return { document, page };
}

function serialize(
  document: ReturnType<typeof parse>['document'],
  page: boolean,
) {
  return page ? document.documentElement.outerHTML : document.body.innerHTML;
}

/** 桌面上画出来的部分：拿掉只在手机上显示的块 */
export function desktopView(html: string): string {
  const { document, page } = parse(html);
  for (const element of document.querySelectorAll('[data-phone="only"]')) {
    element.remove();
  }
  return serialize(document, page);
}

/**
 * 手机上画出来的部分：每一屏的画布里只留带 data-phone 的子元素；
 * 页头的三个导航项手机上不显示（SiteHeader 的样式，导航在展开的菜单里）
 */
export function phoneView(html: string): string {
  const { document, page } = parse(html);
  for (const link of document.querySelectorAll('.site-header .nav-link')) {
    link.remove();
  }
  for (const canvas of document.querySelectorAll('[data-screen] > .canvas')) {
    for (const child of [...canvas.children]) {
      if (!child.hasAttribute('data-phone')) child.remove();
    }
  }
  return serialize(document, page);
}
