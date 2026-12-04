import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import copyMd from '../design/copy.md?raw';
import menuFrame from '../design/screens-mobile/menu.html?raw';
import desktopMenuFrame from '../design/screens/menu.html?raw';
import {
  MENU_BUTTON_LABELS,
  MENU_CTA,
  MENU_DIALOG_LABEL,
  MENU_NAV_LABEL,
  MENU_PRIVACY,
  MENU_ROWS,
  menuContactRows,
} from '../src/data/menu';
import { HOME_HREF, NAV_ITEMS } from '../src/data/site';
import { PHONE_LAYOUT_QUERY } from '../src/scenes/mode';
import phoneCornersSource from '../src/phone/PhoneCorners.astro?raw';
import NotFoundPage from '../src/pages/404.astro';
import AboutPage from '../src/pages/about.astro';
import ContactPage from '../src/pages/contact.astro';
import IndexPage from '../src/pages/index.astro';
import MediaPage from '../src/pages/media.astro';
import PartsPage from '../src/pages/parts.astro';
import PrivacyPage from '../src/pages/privacy.astro';
import ProductsPage from '../src/pages/products.astro';
import ServicesPage from '../src/pages/services.astro';
import { phoneCornersPart } from './phone-helpers';

// 手机上整页一个的角落部件和展开的菜单（P-02，D-12；桌面 D-12b，#108）：每一个正式页面都有、只有一个，
// 文字照抄 design/copy.md「展开的菜单」，画面对照 design/screens-mobile/menu.html 和 design/screens/menu.html。
// 开关、焦点、Esc 的行为在 src/phone/menu.test.ts；样子在截图对比（tests/visual/）。

const PAGES = {
  首页: { page: IndexPage, current: '/' },
  增长服务: { page: ServicesPage, current: '/services/' },
  我们的产品: { page: ProductsPage, current: '/products/' },
  关于我们: { page: AboutPage, current: '/about/' },
  预约沟通: { page: ContactPage, current: '/contact/' },
  '404': { page: NotFoundPage, current: null },
  隐私说明: { page: PrivacyPage, current: '/privacy/' },
} as const;

type PageName = keyof typeof PAGES;
const NAMES = Object.keys(PAGES) as PageName[];

const rendered = new Map<string, string>();

beforeAll(async () => {
  const container = await AstroContainer.create();
  for (const [name, { page }] of Object.entries(PAGES)) {
    rendered.set(name, await container.renderToString(page));
  }
  rendered.set('parts', await container.renderToString(PartsPage));
  rendered.set('media', await container.renderToString(MediaPage));
});

function page(name: string): string {
  const html = rendered.get(name);
  if (!html) throw new Error(`没渲染出 ${name}`);
  return html;
}

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** design/copy.md「展开的菜单」那一节的列表项 */
function designMenu(): string[] {
  const section = copyMd
    .split(/^## /m)
    .find((part) => part.startsWith('展开的菜单'));
  if (!section) throw new Error('copy.md 里没有「展开的菜单」一节');
  return [...section.matchAll(/^- (.+)$/gm)].map((match) => match[1]!);
}

describe('展开的菜单：文字照抄 design/copy.md', () => {
  it('导航的名称、四行、预约沟通、隐私说明、菜单按钮和关闭的叉的名称', () => {
    const lines = designMenu();

    expect(lines).toContain(`导航的无障碍名称：${MENU_NAV_LABEL}`);
    expect(MENU_ROWS).toHaveLength(4);
    for (const row of MENU_ROWS)
      expect(lines).toContain(`${row.no} ${row.label}`);
    expect(lines).toContain(`${MENU_CTA.label} ${MENU_CTA.arrow}`);
    expect(lines).toContain(
      `${MENU_PRIVACY.label}（链接，指到 \`${MENU_PRIVACY.href}\`）`,
    );
    expect(lines).toContain(
      `菜单按钮的无障碍名称：没展开时「${MENU_BUTTON_LABELS.open}」，展开以后「${MENU_BUTTON_LABELS.close}」。桌面上关闭的叉是菜单自己的按钮，名称也是「${MENU_BUTTON_LABELS.close}」`,
    );
    expect(lines).toContain('每一行后面的 ↗ 是装饰，读屏不念');
  });

  it('对话框的名称是「菜单」（design/motion.md「手机版 · 展开的菜单」）', () => {
    expect(MENU_DIALOG_LABEL).toBe('菜单');
  });

  it('第一行「首页」回首页；后面三行和页头的导航去同样的地址、同样的顺序', () => {
    const [home, ...rest] = MENU_ROWS;
    expect(home).toMatchObject({ key: 'home', label: '首页', href: HOME_HREF });
    expect(rest.map((row) => row.href)).toEqual(
      NAV_ITEMS.map((item) => item.href),
    );
    expect(rest.map((row) => `${row.label} ↗`)).toEqual(
      NAV_ITEMS.map((item) => item.label),
    );
  });

  it('桌面页头的导航不加「首页」（design/copy.md「展开的菜单」）', () => {
    expect(NAV_ITEMS.map((item) => item.label)).not.toContain('首页 ↗');
    expect(NAV_ITEMS.map((item) => item.href)).not.toContain(HOME_HREF);
  });

  it.each([
    ['手机', menuFrame],
    ['桌面', desktopMenuFrame],
  ])(
    '和%s的画面文字一样：编号、四行、预约沟通、隐私说明（【待填】的两行不算）',
    (_, frame) => {
      const frameNav = /<nav[\s\S]*?<\/nav>/.exec(frame)?.[0] ?? '';
      const siteNav =
        /<nav[\s\S]*?<\/nav>/.exec(phoneCornersPart(page('首页')))?.[0] ?? '';

      expect(text(siteNav)).toBe(text(frameNav));
      expect(phoneCornersPart(page('首页'))).toContain(
        `>${MENU_PRIVACY.label}</a>`,
      );
    },
  );

  it('【待填】的邮箱、微信没补齐之前不显示；补齐了的那一行才显示', () => {
    expect(menuContactRows({ email: null, wechat: null })).toEqual([]);
    expect(
      menuContactRows({ email: 'hello@pebblesound.example', wechat: null }),
    ).toEqual([{ label: '邮箱', value: 'hello@pebblesound.example' }]);
    for (const name of NAMES) {
      expect(phoneCornersPart(page(name)), name).not.toContain('<dl');
      expect(phoneCornersPart(page(name)), name).not.toContain('待填');
    }
  });
});

describe('每个正式页面都有、只有一个', () => {
  it.each(NAMES)('%s', (name) => {
    const html = page(name);
    const corners = phoneCornersPart(html);

    expect(html.match(/data-phone-corners/g), name).toHaveLength(1);
    // 放在 <body> 的最后：菜单打开时页面别的部分加 inert
    expect(html.slice(html.indexOf('data-phone-corners'))).not.toMatch(
      /<main\b/,
    );
    expect(corners).toMatch(
      /<button\b[^>]*aria-label="打开菜单"[^>]*aria-expanded="false"[^>]*aria-controls="site-menu"/,
    );
    expect(corners).toMatch(/id="site-menu"[^>]*hidden/);
    expect(corners).toMatch(/<nav\b[^>]*aria-label="主导航"/);
    // 每一行后面的 ↗ 读屏不念
    expect(
      corners.match(/<span\b[^>]*aria-hidden="true"[^>]*>\s*↗\s*<\/span>/g),
    ).toHaveLength(4);
  });

  it.each(NAMES)(
    '%s：桌面每屏右下角的菜单按钮都能打开这个菜单（data-menu-opener）',
    (name) => {
      const html = page(name);
      const openers = [
        ...html.matchAll(/<button\b[^>]*class="menu-button[^"]*"[^>]*>/g),
      ].map((match) => match[0]);

      expect(openers.length, name).toBeGreaterThan(0);
      for (const opener of openers) {
        expect(opener).toContain('data-menu-opener');
        expect(opener).toContain('aria-controls="site-menu"');
        expect(opener).toContain('aria-expanded="false"');
      }
    },
  );

  it.each(NAMES)(
    '%s：当前页那一行（或预约沟通、隐私说明）标 aria-current，只有一个',
    (name) => {
      const corners = phoneCornersPart(page(name));
      const current = PAGES[name].current;
      const marked = [
        ...corners.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*aria-current="page"/g),
      ].map((match) => match[1]);

      expect(marked).toEqual(current ? [current] : []);
    },
  );

  it('部件陈列、示例图片这类开发用的页面没有', () => {
    expect(page('parts')).not.toContain('data-phone-corners');
    expect(page('media')).not.toContain('data-phone-corners');
  });
});

describe('桌面上只加载菜单', () => {
  it('角落部件的脚本只在手机上加载代码：媒体查询和 src/scenes/mode.ts 的 PHONE_LAYOUT_QUERY 一样', () => {
    expect(phoneCornersSource).toContain(
      `window.matchMedia('${PHONE_LAYOUT_QUERY}')`,
    );
    expect(phoneCornersSource).toContain("import('./start')");
  });

  it('菜单的接线手机和桌面都跑（桌面每屏右下角的按钮也打开它）', () => {
    expect(phoneCornersSource).toContain(
      "import { startMenu } from './start-menu'",
    );
  });
});
