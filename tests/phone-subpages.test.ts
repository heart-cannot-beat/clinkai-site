import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import AboutScreen from '../src/about/AboutScreen.astro';
import { ABOUT_PHONE_HEADING, ABOUT_ROWS_LABEL } from '../src/data/about';
import { PRODUCTS_PHONE_HEADING } from '../src/data/products';
import { SERVICES_HEADING, SERVICES_PHONE_HEADING } from '../src/data/services';
import ProductsIntroScreen from '../src/products/ProductsIntroScreen.astro';
import ServicesScreen from '../src/services/ServicesScreen.astro';
import { desktopView, phoneView } from './phone-helpers';

// 子页面的手机那一份（P-02）：照 design/screens-mobile/ 对应的那一帧。
// 读得到的文字、无障碍说明和那一帧对照；位置、字号靠截图对比（tests/visual/phone.spec.ts）。
// 圆点和菜单按钮手机上整页一个（src/phone/PhoneCorners.astro），不在每一屏里，对照时从那一帧里拿掉。

const mobileFrames = import.meta.glob<string>(
  '../design/screens-mobile/page-*.html',
  { query: '?raw', import: 'default', eager: true },
);

const SCREENS = [
  { name: 'page-products', component: ProductsIntroScreen },
  { name: 'page-services', component: ServicesScreen },
  { name: 'page-about', component: AboutScreen },
] as const;

type ScreenName = (typeof SCREENS)[number]['name'];

const rendered = new Map<ScreenName, string>();

beforeAll(async () => {
  const container = await AstroContainer.create();
  for (const screen of SCREENS) {
    rendered.set(screen.name, await container.renderToString(screen.component));
  }
});

const site = (name: ScreenName) => rendered.get(name)!;

/** 那一帧 <body> 里的内容：菜单按钮整页一个，不算在这一屏里；【待填】的块站点不渲染 */
function frame(name: ScreenName): string {
  const html = mobileFrames[`../design/screens-mobile/${name}.html`];
  if (!html) throw new Error(`手机稿里没有 ${name}.html`);
  return html
    .slice(html.indexOf('<body>') + '<body>'.length)
    .replace(/<button\b[\s\S]*?<\/button>/g, '')
    .replace(/<dl\b[\s\S]*?<\/dl>/g, '');
}

function decode(value: string): string {
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&#8217;', '’')
    .replaceAll('&amp;', '&');
}

function textRuns(html: string): string[] {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '')
    .split(/<[^>]+>/)
    .map((run) => decode(run).replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function descriptions(html: string): string[] {
  return [...html.matchAll(/\s(?:aria-label|alt)="([^"]+)"/g)].map((match) =>
    decode(match[1]!),
  );
}

/** 大标题的字：一行一项 */
const headingLines = (html: string) =>
  textRuns(/<h1[^>]*lang="en"[\s\S]*?<\/h1>/.exec(html)?.[0] ?? '');

describe('手机：子页面照抄 design/screens-mobile/', () => {
  it.each(SCREENS.map((screen) => screen.name))(
    '%s：读得到的文字一字不差，顺序也一样',
    (name) => {
      expect(textRuns(phoneView(site(name)))).toEqual(textRuns(frame(name)));
    },
  );

  it('page-products、page-services：无障碍说明和那一帧一致', () => {
    for (const name of ['page-products', 'page-services'] as const) {
      expect(descriptions(phoneView(site(name))), name).toEqual(
        descriptions(frame(name)),
      );
    }
  });

  it('page-about：六行清单的名称照桌面（手机稿写成了首屏图例的「全案的六层」，设计侧在 #95 确认是稿子写错了）', () => {
    const phone = descriptions(phoneView(site('page-about')));
    const expected = descriptions(frame('page-about')).map((label) =>
      label === '全案的六层' ? ABOUT_ROWS_LABEL : label,
    );

    expect(descriptions(frame('page-about'))).toContain('全案的六层');
    expect(phone).toEqual(expected);
    expect(descriptions(desktopView(site('page-about')))).toContain(
      ABOUT_ROWS_LABEL,
    );
  });

  it('大标题的拆法照那一帧，字和桌面一样', () => {
    expect(headingLines(phoneView(site('page-products')))).toEqual([
      ...PRODUCTS_PHONE_HEADING,
    ]);
    expect(headingLines(phoneView(site('page-services')))).toEqual([
      ...SERVICES_PHONE_HEADING,
    ]);
    expect(headingLines(phoneView(site('page-about')))).toEqual([
      ...ABOUT_PHONE_HEADING,
    ]);

    const words = (lines: readonly string[]) => lines.join(' ');
    expect(words(PRODUCTS_PHONE_HEADING)).toBe('OUR OWN TOOLS');
    expect(words(SERVICES_PHONE_HEADING)).toBe(words(SERVICES_HEADING));
    expect(words(ABOUT_PHONE_HEADING)).toBe('WHO WE ARE');
  });

  it('桌面那一份里没有手机的块，手机那一份里没有桌面的块', () => {
    for (const { name } of SCREENS) {
      expect(desktopView(site(name)), name).not.toContain('data-phone="only"');
      expect(phoneView(site(name)).match(/<h1\b/g), name).toHaveLength(1);
    }
  });
});
