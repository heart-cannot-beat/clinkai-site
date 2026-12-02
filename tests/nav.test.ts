import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import copyMd from '../design/copy.md?raw';
import { NAV_ITEMS } from '../src/data/site';
import NotFoundPage from '../src/pages/404.astro';
import AboutPage from '../src/pages/about.astro';
import ContactPage from '../src/pages/contact.astro';
import IndexPage from '../src/pages/index.astro';
import PrivacyPage from '../src/pages/privacy.astro';
import ProductsPage from '../src/pages/products.astro';
import ServicesPage from '../src/pages/services.astro';

// 页头的导航，所有带页头的页面一起查（W-04，#81：12-02 拿掉了「作品」；
// W-05，#83：「增长服务」12-02 下午起去自己的页面 /services/，不再跳回首页首屏）。
// 导航的文字照抄 design/copy.md「所有页面共用」那一行；每一页的每一个页头（首页每屏一个）都是这几项、这个顺序。
// 手机上（767 以下）页头只留标志和「预约沟通」，导航在展开的菜单里（P-02，见 tests/phone-menu.test.ts）。

const PAGES = {
  首页: IndexPage,
  增长服务: ServicesPage,
  我们的产品: ProductsPage,
  关于我们: AboutPage,
  预约沟通: ContactPage,
  '404': NotFoundPage,
  隐私说明: PrivacyPage,
} as const;

type PageName = keyof typeof PAGES;

const rendered = new Map<PageName, string>();

beforeAll(async () => {
  const container = await AstroContainer.create();
  for (const [name, page] of Object.entries(PAGES)) {
    rendered.set(name as PageName, await container.renderToString(page));
  }
});

// 去掉标签，只看读得到的文字
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function page(name: PageName): string {
  const html = rendered.get(name);
  if (!html) throw new Error(`没渲染出 ${name}`);
  return html;
}

/** 一页里所有页头的 HTML */
function headers(html: string): string[] {
  return [
    ...html.matchAll(/<header\b[^>]*\bsite-header\b[^>]*>[\s\S]*?<\/header>/g),
  ].map((match) => match[0]);
}

/** design/copy.md 里「导航：」那一行，按「 / 」拆开 */
function designNav(): string[] {
  const line = copyMd.match(/^- 导航：(.+)$/m)?.[1];
  if (!line) throw new Error('copy.md 里没有「导航：」这一行');
  return line.split(' / ');
}

const NAMES = Object.keys(PAGES) as PageName[];

describe('页头的导航', () => {
  it('文字和顺序照抄 design/copy.md：增长服务、我们的产品、关于我们', () => {
    expect(designNav()).toEqual(['增长服务 ↗', '我们的产品 ↗', '关于我们 ↗']);
    expect(NAV_ITEMS.map((item) => item.label)).toEqual(designNav());
  });

  it.each(NAMES)(
    '%s：每个页头都是这三项加「预约沟通」，没有「作品」',
    (name) => {
      const found = headers(page(name));

      expect(found.length, name).toBeGreaterThan(0);
      for (const header of found) {
        expect(text(header)).toBe(
          'CLINKAI 增长服务 ↗ 我们的产品 ↗ 关于我们 ↗ 预约沟通 →',
        );
      }
    },
  );

  it.each(NAMES)(
    '%s：每个页头的「增长服务」都去 /services/，「我们的产品」「关于我们」去各自的页面',
    (name) => {
      for (const header of headers(page(name))) {
        const links = [
          ...header.matchAll(/<a\b[^>]*\shref="([^"]*)"[^>]*>\s*([^<]+?)\s*</g),
        ]
          .map((match) => [match[2], match[1]])
          .filter(([label]) => label?.endsWith('↗'));

        expect(links).toEqual([
          ['增长服务 ↗', '/services/'],
          ['我们的产品 ↗', '/products/'],
          ['关于我们 ↗', '/about/'],
        ]);
      }
    },
  );

  it.each(NAMES)('%s：没有链接指到 #work、#services', (name) => {
    expect(page(name)).not.toMatch(/href="[^"]*#work"/);
    expect(page(name)).not.toMatch(/href="[^"]*#services"/);
  });

  it('增长服务页的页头里，「增长服务」标成当前页，只有这一项', () => {
    const [header, ...rest] = headers(page('增长服务'));

    expect(rest).toHaveLength(0);
    expect(header?.match(/aria-current="page"/g)).toHaveLength(1);
    expect(header).toMatch(/aria-current="page"[^>]*>\s*增长服务 ↗/);
  });

  it('产品页第 3 屏的「收作品」「已交稿」不是导航，还在', () => {
    const words = text(page('我们的产品'));

    expect(words).toContain('收作品');
    expect(words).toContain('已交稿');
  });
});
