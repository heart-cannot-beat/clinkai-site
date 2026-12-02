// 手机的界线和退路（P-02，design/motion.md「通用规则」12-02 改过的两条），在真的浏览器里看：
// 767 以下按手机稿排、按「手机版」动；768 以上照旧（1440 画布等比缩放），其中手指设备是静态帧；
// 微信内置浏览器、「减少动态效果」不管多宽都是静态帧，不请求 GSAP。判断的单元测试在 src/scenes/mode.test.ts。
import { expect, test, type Browser } from '@playwright/test';
import { serveFromDisk, SITE_ORIGIN } from './routes';

const WECHAT_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x18003233) NetType/WIFI Language/zh_CN';

interface Case {
  name: string;
  width: number;
  touch: boolean;
  reducedMotion?: boolean;
  userAgent?: string;
  mode: 'motion' | 'static';
  layout: 'phone' | 'desktop';
}

const CASES: Case[] = [
  {
    name: '767 宽、鼠标',
    width: 767,
    touch: false,
    mode: 'motion',
    layout: 'phone',
  },
  {
    name: '768 宽、鼠标',
    width: 768,
    touch: false,
    mode: 'motion',
    layout: 'desktop',
  },
  {
    name: '390 宽、手指',
    width: 390,
    touch: true,
    mode: 'motion',
    layout: 'phone',
  },
  {
    name: '768 宽、手指（平板）',
    width: 768,
    touch: true,
    mode: 'static',
    layout: 'desktop',
  },
  {
    name: '1024 宽、手指（平板）',
    width: 1024,
    touch: true,
    mode: 'static',
    layout: 'desktop',
  },
  {
    name: '390 宽、减少动态效果',
    width: 390,
    touch: true,
    reducedMotion: true,
    mode: 'static',
    layout: 'phone',
  },
  {
    name: '390 宽、微信内置浏览器',
    width: 390,
    touch: true,
    userAgent: WECHAT_IPHONE,
    mode: 'static',
    layout: 'phone',
  },
];

async function open(browser: Browser, setup: Case) {
  const context = await browser.newContext({
    viewport: { width: setup.width, height: 844 },
    deviceScaleFactor: 1,
    hasTouch: setup.touch,
    isMobile: setup.touch,
    reducedMotion: setup.reducedMotion ? 'reduce' : 'no-preference',
    userAgent: setup.userAgent,
  });
  await serveFromDisk(context);
  const requested: string[] = [];
  context.on('request', (request) => requested.push(request.url()));
  const page = await context.newPage();
  await page.goto(`${SITE_ORIGIN}/`);
  await page.waitForLoadState('networkidle');
  return { context, page, requested };
}

for (const setup of CASES) {
  test(`首页：${setup.name}`, async ({ browser }) => {
    const { context, page, requested } = await open(browser, setup);

    const state = await page.evaluate(() => ({
      mode: document.documentElement.getAttribute('data-scene-mode'),
      scale: document.documentElement.style.getPropertyValue('--home-scale'),
      // 整页一个的菜单按钮画出来没有（768 以上整块 display: none）
      corners:
        document
          .querySelector('[data-phone-corners] [data-menu-button]')!
          .getClientRects().length > 0,
    }));

    expect(state.mode).toBe(setup.mode);
    if (setup.layout === 'phone') {
      // 767 以下：不跑整页缩放，整页一个的角落部件在
      expect(state.scale).toBe('');
      expect(state.corners).toBe(true);
    } else {
      expect(Number(state.scale)).toBeCloseTo(setup.width / 1440, 3);
      expect(state.corners).toBe(false);
    }
    // 静态帧不请求 GSAP（手机和桌面的首屏都要 GSAP，动效模式下才请求）
    const gsap = requested.some((url) => /\/gsap\.[\w-]+\.js$/.test(url));
    expect(gsap).toBe(setup.mode === 'motion');
    await context.close();
  });
}
