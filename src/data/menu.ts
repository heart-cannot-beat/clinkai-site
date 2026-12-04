// 展开的菜单（D-12，P-02；桌面 D-12b，#108）。文字照抄 design/copy.md「展开的菜单」，不要改写。
// 画面：手机 design/screens-mobile/menu.html，桌面 design/screens/menu.html。手机上页头只有标志和「预约沟通」，
// 导航都在这里；桌面每屏右下角的菜单按钮打开的也是这个菜单。
// 第一行「首页」（用户 12-04 定），下面三行导航的地址和页头是同一份（src/data/site.ts 的 NAV_ITEMS），
// 这里只写菜单里的字。桌面页头的导航不加「首页」。
import { CONTACT_TODO, DETAIL_LABELS } from './contact';
import { CONTACT_CTA, HOME_HREF, NAV_ITEMS, type NavKey } from './site';

/** 导航的无障碍名称 */
export const MENU_NAV_LABEL = '主导航';

/** 展开以后整个菜单（对话框）的名称（design/motion.md「手机版 · 展开的菜单」） */
export const MENU_DIALOG_LABEL = '菜单';

/** 菜单按钮的名称：没展开时、展开以后 */
export const MENU_BUTTON_LABELS = {
  open: '打开菜单',
  close: '关闭菜单',
} as const;

/** 菜单里的一行：首页，或页头导航里的一项 */
export type MenuKey = 'home' | NavKey;

export interface MenuRow {
  readonly key: MenuKey;
  /** 编号，如 01 */
  readonly no: string;
  /** 菜单里的字，不带后面的 ↗（↗ 是装饰，读屏不念） */
  readonly label: string;
  readonly href: string;
}

/** 每一行后面的箭头，装饰 */
export const MENU_ROW_ARROW = '↗';

const ROWS: readonly { key: MenuKey; no: string; label: string }[] = [
  { key: 'home', no: '01', label: '首页' },
  { key: 'services', no: '02', label: '增长服务' },
  { key: 'products', no: '03', label: '我们的产品' },
  { key: 'about', no: '04', label: '关于我们' },
];

function hrefOf(key: MenuKey): string {
  if (key === 'home') return HOME_HREF;
  const item = NAV_ITEMS.find((nav) => nav.key === key);
  if (!item) throw new Error(`导航里没有「${key}」`);
  return item.href;
}

export const MENU_ROWS: readonly MenuRow[] = ROWS.map((row) => ({
  ...row,
  href: hrefOf(row.key),
}));

/** 「预约沟通 →」：和页头的是同一个地址 */
export const MENU_CTA = {
  label: CONTACT_CTA.label,
  arrow: '→',
  href: CONTACT_CTA.href,
} as const;

/** 隐私说明的链接（copy.md：指到 /privacy/） */
export const MENU_PRIVACY = { label: '隐私说明', href: '/privacy/' } as const;

export interface MenuContactRow {
  readonly label: string;
  readonly value: string;
}

/**
 * 邮箱、微信两行。都是【待填】（copy.md 末尾的清单，值在 src/data/contact.ts）：
 * 没补齐的那一行不显示，两行都没有时整块不显示。
 */
export function menuContactRows(
  todo: { email: string | null; wechat: string | null } = CONTACT_TODO,
): MenuContactRow[] {
  const rows: (MenuContactRow | null)[] = [
    todo.email ? { label: DETAIL_LABELS.email, value: todo.email } : null,
    todo.wechat ? { label: DETAIL_LABELS.wechat, value: todo.wechat } : null,
  ];
  return rows.filter((row): row is MenuContactRow => row !== null);
}
