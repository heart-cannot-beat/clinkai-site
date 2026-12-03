// 手机矮屏（P-02b，#97；design/motion.md「手机版 · 矮屏」）：不截图，只量。
// - 754 高（两帧正中间）：几屏各量几个元素，位置和大小是 664 高、844 高时的平均（差 1px 以内）。
//   664、844 两帧和设计稿逐像素比在 phone.spec.ts 里，这里只看中间是不是按比例过渡。
// - 560 高：首屏那一块缩小、都在屏幕里；版本墙、达人、结尾、产品页第 2、3 屏是 664 高，页面能往下滚；
//   展开的菜单能滚到隐私说明；产品页第 1 屏、增长服务这一屏变长，内容底下留 96。
// - 932 高：和 P-02（#96）一样：离顶的不动，靠底的跟着底边走，居中的挪一半，首屏中间的按 392 ÷ 844。
// 「减少动态效果」下量静态帧（playwright.config.ts 的 phone）。
import { expect, test, type Page } from '@playwright/test';
import { serveFromDisk, SITE_ORIGIN } from './routes';

type Rect = { left: number; top: number; width: number; height: number };

/** 一屏里要量的元素：相对这一屏左上角的位置和大小 */
interface Probe {
  path: string;
  screen: string;
  parts: string[];
}

const PROBES: Probe[] = [
  {
    path: '/',
    screen: '01-hero',
    parts: [
      '.word-1',
      '.word-2',
      '.word-3',
      '[data-hero-legend]',
      '[data-hero-intro]',
      '[data-hero-slab]',
    ],
  },
  {
    path: '/',
    screen: '02-wall-renew',
    parts: [
      '.counter-block',
      '[data-counter-value]',
      '.still-badge',
      '[data-phone-wall-still] > div:first-child',
      '[data-phone-wall-still] > div:last-child',
    ],
  },
  {
    path: '/',
    screen: '04-creators',
    parts: ['.p-main', '.p-sticker', '.p-handle', '.p-period', '.p-caption'],
  },
  {
    path: '/',
    screen: '06-ending',
    parts: ['.p-label', '.p-display', '.p-intro', '.p-actions'],
  },
  {
    path: '/products/',
    screen: 'page-products-ads',
    parts: [
      '.product-name',
      '.product-label',
      '[data-ring-dots]',
      '.example-note',
      '[data-phone-ring] .front [data-ring-stack="3"] > :last-child',
      '[data-phone-ring] .back [data-ring-stack="2"] > :last-child',
    ],
  },
  {
    path: '/products/',
    screen: 'page-products-creators',
    parts: [
      '.product-name',
      '.product-label',
      '[data-phone-deck] [data-deck-card]',
      '[data-phone-deck] [data-deck-card]:nth-child(4)',
      '[data-phone-deck] [data-deck-tag]',
    ],
  },
];

async function open(page: Page, path: string, height: number) {
  await page.setViewportSize({ width: 390, height });
  await page.goto(`${SITE_ORIGIN}${path}`);
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready);
}

/** 这一屏里各元素相对这一屏左上角的位置（第一个匹配的） */
async function measure(page: Page, probe: Probe): Promise<Rect[]> {
  return page.evaluate(
    ({ screen, parts }) => {
      const root = document.querySelector(`[data-screen="${screen}"]`);
      if (!root) throw new Error(`页面上没有 ${screen}`);
      const origin = root.getBoundingClientRect();
      return parts.map((selector) => {
        const element = root.querySelector(selector);
        if (!element) throw new Error(`${screen} 里没有 ${selector}`);
        const box = element.getBoundingClientRect();
        return {
          left: box.left - origin.left,
          top: box.top - origin.top,
          width: box.width,
          height: box.height,
        };
      });
    },
    { screen: probe.screen, parts: probe.parts },
  );
}

for (const probe of PROBES) {
  test(`754 高：${probe.screen} 是 664、844 两帧的平均`, async ({
    context,
  }) => {
    await serveFromDisk(context);
    const page = await context.newPage();
    const at: Record<number, Rect[]> = {};
    for (const height of [664, 754, 844]) {
      await open(page, probe.path, height);
      at[height] = await measure(page, probe);
    }
    probe.parts.forEach((selector, index) => {
      const short = at[664]![index]!;
      const tall = at[844]![index]!;
      const middle = at[754]![index]!;
      for (const key of ['left', 'top', 'width', 'height'] as const) {
        const expected = (short[key] + tall[key]) / 2;
        expect
          .soft(
            Math.abs(middle[key] - expected),
            `${selector} 的 ${key}：754 高时是 ${middle[key].toFixed(2)}，两帧平均 ${expected.toFixed(2)}`,
          )
          .toBeLessThanOrEqual(1);
      }
    });
  });
}

/** 932 高时比 844 高时往下挪多少（P-02 的写法） */
const TALL_SHIFT: { probe: string; parts: number[] }[] = [
  // 首屏：第一行不动；第二行、整摞按 392 ÷ 844 的比例；第三行、图例、那一句跟着底边
  { probe: '01-hero', parts: [0, 88 * 0.4645, 88, 88, 88, 88 * 0.4645] },
  // 版本墙：计数块跟着底边；墙和「胜出」上下居中
  { probe: '02-wall-renew', parts: [88, 88, 44, 44, 44] },
  // 达人：中间那条、贴纸、账号名、句号上下居中；小节标签跟着底边
  { probe: '04-creators', parts: [44, 44, 44, 44, 88] },
  // 结尾：整块照上下留白的比例，41/57 在上面
  { probe: '06-ending', parts: [0, 0, 0, 0].map(() => (88 * 41) / 57) },
  // 产品页第 2 屏：产品名、小节标签不动；小圆点、示例说明、那一圈上下居中
  { probe: 'page-products-ads', parts: [0, 0, 44, 44, 44, 44] },
  // 产品页第 3 屏：产品名、小节标签跟着底边；卡片不动
  { probe: 'page-products-creators', parts: [88, 88, 0, 0, 0] },
];

for (const { probe: name, parts } of TALL_SHIFT) {
  const probe = PROBES.find((item) => item.screen === name)!;
  test(`932 高：${name} 和 P-02 一样`, async ({ context }) => {
    await serveFromDisk(context);
    const page = await context.newPage();
    await open(page, probe.path, 844);
    const tall = await measure(page, probe);
    await open(page, probe.path, 932);
    const taller = await measure(page, probe);
    probe.parts.forEach((selector, index) => {
      const shift = taller[index]!.top - tall[index]!.top;
      expect
        .soft(
          Math.abs(shift - parts[index]!),
          `${selector}：932 高时往下挪了 ${shift.toFixed(2)}，应该是 ${parts[index]!.toFixed(2)}`,
        )
        .toBeLessThanOrEqual(1);
      expect.soft(taller[index]!.left).toBeCloseTo(tall[index]!.left, 1);
      expect.soft(taller[index]!.width).toBeCloseTo(tall[index]!.width, 1);
    });
  });
}

test('560 高：首屏那一块缩小，三行大字、图例、那一句都在页头和角落部件之间', async ({
  context,
}) => {
  await serveFromDisk(context);
  const page = await context.newPage();
  await open(page, '/', 560);
  const hero = PROBES[0]!;
  const rects = await measure(page, hero);
  const screen = await page.evaluate(
    () =>
      document.querySelector('[data-screen="01-hero"]')!.getBoundingClientRect()
        .height,
  );
  expect(screen).toBe(560);
  hero.parts.slice(0, 5).forEach((selector, index) => {
    const box = rects[index]!;
    expect.soft(box.top, `${selector} 压到页头`).toBeGreaterThanOrEqual(58);
    expect
      .soft(box.top + box.height, `${selector} 压到角落部件`)
      .toBeLessThanOrEqual(560 - 84 + 0.5);
    expect.soft(box.left, `${selector} 出了左边`).toBeGreaterThanOrEqual(0);
    expect
      .soft(box.left + box.width, `${selector} 出了右边`)
      .toBeLessThanOrEqual(390);
  });
  // 那一块缩小的倍数 (560 − 142) ÷ 522：第一行大字 52px 跟着缩
  const fontSize = await page.evaluate(() =>
    parseFloat(getComputedStyle(document.querySelector('.word-1')!).fontSize),
  );
  expect(fontSize).toBeCloseTo((52 * (560 - 142)) / 522, 1);
});

for (const { path, screen } of [
  { path: '/', screen: '02-wall-renew' },
  { path: '/', screen: '04-creators' },
  { path: '/', screen: '06-ending' },
  { path: '/products/', screen: 'page-products-ads' },
  { path: '/products/', screen: 'page-products-creators' },
]) {
  test(`560 高：${screen} 照 664 那一帧排，这一屏 664 高，页面能往下滚`, async ({
    context,
  }) => {
    await serveFromDisk(context);
    const page = await context.newPage();
    await open(page, path, 560);
    const state = await page.evaluate((name) => {
      const root = document.querySelector(`[data-screen="${name}"]`)!;
      return {
        height: root.getBoundingClientRect().height,
        scrollHeight: document.documentElement.scrollHeight,
      };
    }, screen);
    expect(state.height).toBe(664);
    expect(state.scrollHeight).toBeGreaterThan(560);
  });
}

test('560 高：展开的菜单照 664 那一帧排，自己往下滚，滚到底隐私说明露出来、不压在关闭按钮上', async ({
  context,
}) => {
  await serveFromDisk(context);
  const page = await context.newPage();
  await open(page, '/products/', 560);
  await page.locator('[data-menu-button]').click();
  const sheet = page.locator('[data-menu-sheet]');
  await expect(sheet).toBeVisible();
  const state = await sheet.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    const privacy = element.querySelector('.menu-privacy')!;
    const button = document.querySelector('[data-menu-button]')!;
    return {
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      privacy: privacy.getBoundingClientRect().toJSON() as DOMRect,
      button: button.getBoundingClientRect().toJSON() as DOMRect,
    };
  });
  expect(state.scrollHeight).toBe(664);
  expect(state.clientHeight).toBe(560);
  expect(state.privacy.top).toBeGreaterThanOrEqual(0);
  expect(state.privacy.bottom).toBeLessThanOrEqual(state.button.top);
});

for (const { path, screen, content } of [
  { path: '/products/', screen: 'page-products', content: '.phone-tools' },
  { path: '/services/', screen: 'page-services', content: '.phone-rows' },
]) {
  test(`560 高：${screen} 内容照 844 那一帧往下排，这一屏变长，内容底下留 96`, async ({
    context,
  }) => {
    await serveFromDisk(context);
    const page = await context.newPage();
    for (const height of [560, 844, 932]) {
      await open(page, path, height);
      const state = await page.evaluate(
        ({ name, last }) => {
          const root = document.querySelector(`[data-screen="${name}"]`)!;
          const box = root.getBoundingClientRect();
          const bottom = root
            .querySelector(last)!
            .getBoundingClientRect().bottom;
          return { height: box.height, room: box.bottom - bottom };
        },
        { name: screen, last: content },
      );
      // 放得下时是一个屏高；放不下时这一屏正好是内容的底 + 96
      expect(state.height).toBeCloseTo(Math.max(height, state.height), 0);
      expect(state.room).toBeGreaterThanOrEqual(96 - 0.5);
      if (state.height > height) expect(state.room).toBeCloseTo(96, 0);
    }
  });
}
