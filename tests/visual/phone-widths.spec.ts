// 手机的几种宽度（P-02）：360、390、430 下，每一页都没有横向滚动条，大标题不出界。
// 手机稿是 390 宽画的；更窄或更宽的手机边距和字号不变，内容跟着宽度排，大标题放不下时跟着宽度缩小
// （design/README.md「手机上的通用规则」第 4 条）。不截图，只量。
// 矮屏（P-02b）：每种宽度都在 664 高、844 高各量一遍；首页另看版本墙的「胜出」不在页头胶囊底下，
// 产品页另看第 3 屏「收作品」那张卡的账号名不在大标题底下。
import { expect, test, type Page } from '@playwright/test';
import { serveFromDisk, SITE_ORIGIN } from './routes';

/** 站点的每一页 */
const PAGES = [
  '/',
  '/services/',
  '/products/',
  '/about/',
  '/contact/',
  '/privacy/',
  '/404.html',
];

const WIDTHS = [360, 390, 430];

/** 两帧的屏高 */
const HEIGHTS = [664, 844];

type Box = { top: number; bottom: number; left: number; right: number };

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** 一屏里两个元素的位置（不在页面上时报错） */
async function boxes(
  page: Page,
  screen: string,
  first: string,
  second: string,
): Promise<[Box, Box]> {
  return page.evaluate(
    ({ screen, first, second }) => {
      const root = document.querySelector(`[data-screen="${screen}"]`);
      const box = (selector: string) => {
        const element = root?.querySelector(selector);
        if (!element) throw new Error(`${screen} 里没有 ${selector}`);
        const { top, bottom, left, right } = element.getBoundingClientRect();
        return { top, bottom, left, right };
      };
      return [box(first), box(second)] as [Box, Box];
    },
    { screen, first, second },
  );
}

/** 算大标题的字号下限：比这大的字都查出界（手机上最小的大字是产品名那两行，40px） */
const DISPLAY_SIZE = 40;

for (const width of WIDTHS) {
  for (const height of HEIGHTS) {
    for (const path of PAGES) {
      test(`${width}×${height}：${path}`, async ({ context }) => {
        const traffic = await serveFromDisk(context);
        const page = await context.newPage();
        await page.setViewportSize({ width, height });
        await page.goto(`${SITE_ORIGIN}${path}`);
        await page.waitForLoadState('load');
        await page.evaluate(() => document.fonts.ready);

        const result = await page.evaluate((minSize) => {
          const root = document.documentElement;
          // 字号够大、看得见的字：量字本身占的范围（Range），不量它所在的块
          const overflowing: string[] = [];
          const walker = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT,
          );
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent?.trim();
            const parent = node.parentElement;
            if (!text || !parent) continue;
            if (parseFloat(getComputedStyle(parent).fontSize) < minSize)
              continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const box of range.getClientRects()) {
              if (box.width === 0) continue;
              if (box.left < -0.5 || box.right > window.innerWidth + 0.5) {
                overflowing.push(
                  `${text}（${box.left.toFixed(1)} → ${box.right.toFixed(1)}）`,
                );
              }
            }
          }
          return {
            scrollWidth: root.scrollWidth,
            innerWidth: window.innerWidth,
            overflowing,
          };
        }, DISPLAY_SIZE);

        expect(result.innerWidth).toBe(width);
        expect(result.scrollWidth, '有横向滚动条').toBeLessThanOrEqual(width);
        expect(result.overflowing, '大标题出界').toEqual([]);
        expect(traffic.external, '请求了站外地址').toEqual([]);

        if (path === '/') {
          const [badge, pill] = await boxes(
            page,
            '02-wall-renew',
            '.still-badge',
            '.site-header',
          );
          expect(badge.top, '「胜出」压在页头胶囊底下').toBeGreaterThanOrEqual(
            pill.bottom,
          );
        }
        if (path === '/products/') {
          // 静态帧里位置 3（收作品）是第 4 张卡
          const [tag, name] = await boxes(
            page,
            'page-products-creators',
            '[data-phone-deck] [data-deck-card]:nth-child(4) [data-deck-tag]',
            '.product-name',
          );
          expect(
            overlaps(tag, name),
            '「收作品」那张的账号名压在大标题底下',
          ).toBe(false);
        }
      });
    }
  }
}
