// 手机的截图对比（P-02）：390×844 下，站点的每一屏、每一页和 design/screens-mobile/ 里的那一帧逐像素比。
// 基准图同一次运行里现渲染，字体换成站点自托管的那份，视频不给（停在封面上），和桌面的一样（screens.spec.ts）。
// 说明见 docs/visual-compare.md「手机」。跑法：npm run test:visual。
import { writeFile } from 'node:fs/promises';
import {
  expect,
  test,
  type Locator,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { hideImages, settle, shoot, toPng, type FrameState } from './capture';
import { compare, type Bitmap, type Difference } from './compare';
import { PHONE_SCREENS, PHONE_VIEWPORT } from './phone';
import { NUMBERS_ATTACHMENT, percent, type ScreenNumbers } from './reporter';
import { DESIGN_ORIGIN, serveFromDisk, SITE_ORIGIN } from './routes';
import { DESIGN_FRAME, LAYOUT, WITH_IMAGES } from './screens';

interface Shots {
  state: FrameState;
  /** 这一帧在整页里离顶多远 */
  top: number;
  height: number;
  withImages: Bitmap;
  layout: Bitmap;
}

/** 等两帧：滚动以后固定在角落的部件要按新位置换颜色（src/phone/corners.ts） */
async function twoFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
}

/** 滚到这一帧的顶边正好在窗口顶上，再给它截两张图（带图片的、藏起图片的） */
async function shootFrame(
  page: Page,
  frame: Locator,
  renderedOnly: boolean,
): Promise<Omit<Shots, 'height'>> {
  const top = await frame.evaluate(
    (root) => root.getBoundingClientRect().top + window.scrollY,
  );
  await page.evaluate((y) => window.scrollTo(0, y), top);
  await twoFrames(page);
  const state = await settle(page, frame, { renderedOnly });
  await twoFrames(page);
  const withImages = await shoot(page, frame);
  await hideImages(page);
  const layout = await shoot(page, frame);
  return { state, top, withImages, layout };
}

async function keep(
  testInfo: TestInfo,
  pass: string,
  expected: Bitmap,
  actual: Bitmap,
  diff: Difference,
): Promise<void> {
  const images = { expected, actual, diff: diff.image };
  for (const [kind, bitmap] of Object.entries(images)) {
    const name = `${pass}-${kind}.png`;
    const png = toPng(bitmap);
    await writeFile(testInfo.outputPath(name), png);
    await testInfo.attach(name, { body: png, contentType: 'image/png' });
  }
}

for (const screen of PHONE_SCREENS) {
  test(`手机 ${screen.name}`, async ({ context }, testInfo) => {
    const traffic = await serveFromDisk(context);
    const maxLayoutPixels = screen.maxLayoutPixels ?? LAYOUT.maxPixels;

    // 站点：比一屏长的页把视口拉到整页那么高，固定在角落的部件就落在页面底下，和设计稿一样
    const sitePage = await context.newPage();
    await sitePage.goto(`${SITE_ORIGIN}${screen.path}`);
    await sitePage.waitForLoadState('load');
    const siteFrame = sitePage.locator(screen.selector);
    let height = PHONE_VIEWPORT.height;
    if (screen.flow) {
      height = Math.ceil(
        await siteFrame.evaluate((root) => root.getBoundingClientRect().height),
      );
      await sitePage.setViewportSize({ width: PHONE_VIEWPORT.width, height });
    }
    if (screen.openMenu) {
      await sitePage.locator('[data-menu-button]').click();
      // 「减少动态效果」下没有过渡，点了就是打开的样子
      await expect(sitePage.locator('[data-menu-sheet]')).toBeVisible();
    }
    const site = await shootFrame(sitePage, siteFrame, true);
    const siteShots: Shots = { ...site, height };
    await sitePage.close();

    // 设计稿：【待填】的块去掉；挪到和站点那一屏相同的页面位置；比一屏长的页拉到同样高
    const designPage = await context.newPage();
    await designPage.setViewportSize({ width: PHONE_VIEWPORT.width, height });
    await designPage.goto(
      `${DESIGN_ORIGIN}/screens-mobile/${screen.name}.html`,
    );
    const designFrame = designPage.locator(DESIGN_FRAME);
    const removed = screen.removedInDesign ?? [];
    const missingRemoved: string[] = [];
    for (const part of removed) {
      if ((await designFrame.locator(part.selector).count()) === 0) {
        missingRemoved.push(part.selector);
      }
    }
    if (removed.length > 0) {
      await designPage.addStyleTag({
        content: `${removed.map((part) => part.selector).join(', ')} { display: none !important; }`,
      });
    }
    if (screen.flow) {
      await designPage.addStyleTag({
        content: `${DESIGN_FRAME} { height: ${height}px !important; }`,
      });
    }
    // 设计稿那一帧留在页面最上面截（不像桌面那样挪到和站点相同的位置）：手机上站点那一屏的
    // 圆点、菜单按钮是固定在窗口上的，挪下去以后转过角度的贴纸、圆的边上抗锯齿反而对不上
    const design = await shootFrame(designPage, designFrame, false);
    await designPage.close();

    for (const [side, { state }] of [
      ['设计稿', design],
      ['站点', siteShots],
    ] as const) {
      expect
        .soft(state.interTightFaces, `${side}：Inter Tight 没有加载`)
        .toBeGreaterThan(0);
      expect.soft(state.failedFonts, `${side}：有字体加载失败`).toEqual([]);
      expect.soft(state.brokenImages, `${side}：有图片没加载出来`).toEqual([]);
      expect
        .soft(state.movingVideos, `${side}：视频没有停在封面上`)
        .toEqual([]);
    }
    expect
      .soft(
        missingRemoved,
        'phone.ts 里这一屏的 removedInDesign 有设计稿中找不到的选择器',
      )
      .toEqual([]);
    expect.soft(traffic.external, '请求了站外地址').toEqual([]);
    expect.soft(traffic.missing, '请求的文件不存在').toEqual([]);

    const layout = compare(design.layout, siteShots.layout, LAYOUT.tolerance);
    const withImages = compare(
      design.withImages,
      siteShots.withImages,
      WITH_IMAGES.tolerance,
    );
    await keep(testInfo, 'layout', design.layout, siteShots.layout, layout);
    await keep(
      testInfo,
      'with-images',
      design.withImages,
      siteShots.withImages,
      withImages,
    );

    const numbers: ScreenNumbers = {
      screen: `手机 ${screen.name}`,
      layout: {
        differing: layout.differing,
        ratio: layout.ratio,
        maxDelta: layout.maxDelta,
        maxPixels: maxLayoutPixels,
      },
      withImages: {
        differing: withImages.differing,
        ratio: withImages.ratio,
        maxDelta: withImages.maxDelta,
        maxRatio: screen.maxRatioWithImages,
      },
    };
    await testInfo.attach(NUMBERS_ATTACHMENT, {
      body: JSON.stringify(numbers),
      contentType: 'application/json',
    });

    expect
      .soft(
        layout.differing,
        `藏起图片后（版式、文字、色块），有 ${layout.differing} 个像素和设计稿差得超过 ${LAYOUT.tolerance}` +
          `（最大差值 ${layout.maxDelta}），上限 ${maxLayoutPixels} 个。看 layout-diff.png`,
      )
      .toBeLessThanOrEqual(maxLayoutPixels);
    expect
      .soft(
        withImages.ratio,
        `带图片比，${percent(withImages.ratio)} 的像素和设计稿差得超过 ${WITH_IMAGES.tolerance}，` +
          `上限 ${percent(screen.maxRatioWithImages)}。看 with-images-diff.png`,
      )
      .toBeLessThanOrEqual(screen.maxRatioWithImages);
  });
}
