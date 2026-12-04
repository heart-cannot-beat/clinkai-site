// 手机上整页一个的圆点旁边的暂停键（P-02，src/phone/corners.ts）：圆点底下是哪一屏，就只露那一屏的暂停键；
// 没有要停的屏（结尾）一个也不露。在真的浏览器、动效模式下看：hidden 有没有被样式盖掉（#101 发现的）。
import { expect, test } from '@playwright/test';
import { serveFromDisk, SITE_ORIGIN } from './routes';

test.use({ reducedMotion: 'no-preference' });

test('首页：首屏、达人屏各只露自己那一个暂停键，结尾一个也不露', async ({
  context,
}) => {
  await serveFromDisk(context);
  const page = await context.newPage();
  await page.goto(`${SITE_ORIGIN}/`);
  await page.waitForLoadState('load');
  await expect(page.locator('html')).toHaveAttribute(
    'data-scene-mode',
    'motion',
  );

  const shown = async (scene: string) => {
    await page.evaluate((name) => {
      const element = document.querySelector(`[data-scene="${name}"]`)!;
      window.scrollTo(
        0,
        element.getBoundingClientRect().top + window.scrollY + 200,
      );
    }, scene);
    // 圆点按滚动后的位置重新定（下一帧）
    await page.waitForTimeout(300);
    return page.evaluate(
      () =>
        [
          ...document.querySelectorAll<HTMLElement>(
            '[data-phone-keys] .pause-key',
          ),
        ].filter((key) => key.getClientRects().length > 0).length,
    );
  };

  await expect.poll(() => shown('01-hero')).toBe(1);
  await expect.poll(() => shown('04-creators')).toBe(1);
  await expect.poll(() => shown('06-ending')).toBe(0);
});
