// 每屏两份（P-02，src/home/Screen.astro 的 data-phone）：藏起来的那一份不能加载图片和视频，也不能被读屏念两遍。
// 手机（390）和桌面（1440）各走一遍每一页：从上滚到下，看下载的图是不是都是画出来的那些，一级标题是不是只有一个。
// 量的是网络请求，不是 <img> 的 currentSrc：两份里同一张图、同一档尺寸时，藏着的那一个会直接用缓存里的
// （currentSrc 也有了），但没有多下载。
import { expect, test } from '@playwright/test';
import { PHONE_VIEWPORT } from './phone';
import { serveFromDisk, SITE_ORIGIN } from './routes';
import { VIEWPORT } from './screens';

const PAGES = ['/', '/services/', '/products/', '/about/', '/contact/'];

const SIZES = [
  { name: '手机', viewport: PHONE_VIEWPORT },
  { name: '桌面', viewport: VIEWPORT },
];

for (const { name, viewport } of SIZES) {
  for (const path of PAGES) {
    test(`${name}：${path} 藏起来的那一份不下载、不念`, async ({ context }) => {
      await serveFromDisk(context);
      const requested = new Set<string>();
      context.on('request', (request) => {
        if (request.resourceType() === 'image') requested.add(request.url());
      });
      const page = await context.newPage();
      await page.setViewportSize(viewport);
      await page.goto(`${SITE_ORIGIN}${path}`);
      await page.waitForLoadState('load');

      // 一屏一屏滚到底，延迟加载的图该下载的都下载了
      const height = await page.evaluate(
        () => document.documentElement.scrollHeight,
      );
      for (let y = 0; y < height; y += viewport.height / 2) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await page.waitForTimeout(50);
      }
      await page.waitForLoadState('networkidle');

      // 画出来的图用的那些地址；下载过的图都应该在里面
      const shown = new Set(
        await page.evaluate(() =>
          [...document.querySelectorAll('img')]
            .filter((img) => img.getClientRects().length > 0)
            .map((img) => img.currentSrc)
            .filter(Boolean),
        ),
      );
      const wasted = [...requested].filter((url) => !shown.has(url));
      expect(wasted, '下载了没显示的图').toEqual([]);

      const videos = await page.evaluate(() =>
        [...document.querySelectorAll('video')]
          .filter((video) => video.getClientRects().length === 0)
          .filter((video) => video.readyState > 0 || !video.paused)
          .map((video) => video.getAttribute('aria-label') ?? 'video'),
      );
      expect(videos, '没显示的视频开始加载了').toEqual([]);

      // 读屏看得到的一级标题只有一个（首页没有一级标题以外的标题要求，首屏的三行大字是 h1）
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    });
  }
}
