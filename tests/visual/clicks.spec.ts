// 动效模式下，首页每一屏看得见的链接和按钮都点得到（#51）。
// 截图对比开着「减少动态效果」看静态帧；这一条关掉它，走滚动场景：每个场景拨到几个进度点，在每个看得见的
// 链接、按钮的中心问浏览器「这里点下去落在谁身上」，落在别的元素上就算点不到。
// 原来第 3 屏的第 2 拍整层叠在第 1 拍上面，曾经这样盖住了第 1 拍的页头。
// 按时间自己播的版本墙（W-01）不看进度，等它播到赢家抬起来、开始翻新的那几秒再查（抬起来的那张最靠前）。
// 「我们的产品」的第 2、3 屏（#56）也是按时间播的：一圈转着、卡片走着的时候，页头和「预约演示」照样点得到。
// 不截图、不和设计稿比，和截图对比放在一起是因为要用同一套浏览器和从磁盘答请求的办法（routes.ts）。
import { expect, test, type BrowserContext } from '@playwright/test';
import { serveFromDisk, SITE_ORIGIN } from './routes';

test.use({ reducedMotion: 'no-preference' });

/** 每个场景看这几个进度点：开头、两拍中间、结尾 */
const PROGRESS = [0, 0.2, 0.5, 0.8, 1];
/** 按时间自己播的场景：停在开头，等到这几个时刻（毫秒，从开始滚到这一屏算）再查：进场中、选出一张、翻新中 */
const CLOCK_WAITS = [2000, 5000, 7000];

async function everyLinkClickable(context: BrowserContext, path: string) {
  const traffic = await serveFromDisk(context);
  const page = await context.newPage();
  await page.goto(`${SITE_ORIGIN}${path}`);
  await expect(page.locator('html')).toHaveAttribute(
    'data-scene-mode',
    'motion',
  );

  const scenes = await page
    .locator('[data-scene]')
    .evaluateAll((all) => all.map((scene) => scene.dataset.scene ?? ''));
  expect(scenes.length, `${path} 没有场景`).toBeGreaterThan(0);

  const blocked: string[] = [];
  for (const name of scenes) {
    const scene = page.locator(`[data-scene="${name}"]`);
    const clock = await scene.evaluate((element) =>
      element.hasAttribute('data-scene-clock'),
    );
    // 按时间播的场景：先滚到这一屏（钟从这时开始走），再按 CLOCK_WAITS 等
    if (clock) {
      await scene.evaluate((element) =>
        window.scrollTo(
          0,
          element.getBoundingClientRect().top + window.scrollY,
        ),
      );
    }
    const startedAt = Date.now();
    for (const [step, progress] of clock
      ? CLOCK_WAITS.map((wait) => [wait, 0] as const)
      : PROGRESS.map((at) => [at, at] as const)) {
      if (clock) {
        await page.waitForTimeout(Math.max(0, step - (Date.now() - startedAt)));
      }
      await scene.evaluate(async (element, at) => {
        const box = element.getBoundingClientRect();
        const run = box.height - window.innerHeight;
        window.scrollTo(0, box.top + window.scrollY + run * at);
        // 等 ScrollTrigger 按新位置把时间线拨好、浏览器画完
        for (let frame = 0; frame < 3; frame += 1) {
          await new Promise((done) => requestAnimationFrame(done));
        }
      }, progress);
      await expect(scene, `${name} 的时间线没有建好`).toHaveAttribute(
        'data-scene-ready',
      );

      const misses = await scene.evaluate((element) => {
        const describe = (target: Element | null) => {
          if (!target) return '（什么都没有）';
          const screen = target
            .closest('[data-screen]')
            ?.getAttribute('data-screen');
          const kind = target.classList[0] ? `.${target.classList[0]}` : '';
          return `${target.tagName.toLowerCase()}${kind}（${screen ?? '屏外'}）`;
        };
        const out: string[] = [];
        for (const target of element.querySelectorAll<HTMLElement>(
          'a[href], button',
        )) {
          // 藏起来的（display、visibility、透明度为 0）不算，看不见也就没人去点
          if (
            !target.checkVisibility({
              opacityProperty: true,
              visibilityProperty: true,
            })
          ) {
            continue;
          }
          const box = target.getBoundingClientRect();
          const x = box.left + box.width / 2;
          const y = box.top + box.height / 2;
          if (box.width === 0 || box.height === 0) continue;
          if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
          const hit = document.elementFromPoint(x, y);
          if (hit && target.contains(hit)) continue;
          const label = (
            target.getAttribute('aria-label') ??
            target.textContent ??
            ''
          ).trim();
          out.push(`「${label}」${describe(target)} → ${describe(hit)}`);
        }
        return out;
      });
      for (const miss of misses)
        blocked.push(
          clock
            ? `${name} 第 ${step} 毫秒：${miss}`
            : `${name} 进度 ${progress}：${miss}`,
        );
    }
  }

  expect(blocked, '这些链接、按钮被别的元素盖住了，点不到').toEqual([]);
  expect.soft(traffic.external, '请求了站外地址').toEqual([]);
  expect.soft(traffic.missing, '请求的文件不存在').toEqual([]);
}

test('首页动效：每一屏看得见的链接和按钮都点得到', async ({ context }) => {
  await everyLinkClickable(context, '/');
});

test('我们的产品动效：第 2、3 屏看得见的链接和按钮都点得到', async ({
  context,
}) => {
  await everyLinkClickable(context, '/products/');
});
