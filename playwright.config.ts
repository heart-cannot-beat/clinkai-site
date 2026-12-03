import { defineConfig } from '@playwright/test';
import { PHONE_VIEWPORT } from './tests/visual/phone';
import { VIEWPORT } from './tests/visual/screens';

// 截图对比（P-07）：站点的每一屏和 design/screens/ 里的设计稿逐像素比。说明见 docs/visual-compare.md。
// 手机（P-02）另一组：390×844，和 design/screens-mobile/ 比（phone.spec.ts）。
// 不起服务器：页面和素材都由 tests/visual/routes.ts 从磁盘上答，所以要先构建（npm run test:visual 会先构建）。
export default defineConfig({
  testDir: 'tests/visual',
  // *.test.ts 是 Vitest 的单元测试，不归这里跑
  testMatch: '**/*.spec.ts',
  outputDir: 'test-results',
  forbidOnly: Boolean(process.env.CI),
  // 比的是确定的画面，失败了重跑也不该通过
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['./tests/visual/reporter.ts'],
  ],
  use: {
    browserName: 'chromium',
    launchOptions: {
      // 文字一律用灰度抗锯齿。Linux 上 Chromium 会按图层决定小字用不用 LCD 次像素抗锯齿（带彩边），
      // 站点整页和设计稿单屏的图层不一样，同样的字能画成两种样子；macOS 本来就不用 LCD，不受影响。
      args: ['--disable-lcd-text'],
    },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    locale: 'zh-CN',
    // 「减少动态效果」下站点显示静态帧，设计稿的每个文件也是静态的那一帧
    reducedMotion: 'reduce',
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: '**/phone*.spec.ts',
      use: { viewport: VIEWPORT },
    },
    {
      // 手机：390×844，手指操作（hover: none、pointer: coarse），和 iPhone 一样窄的那一套
      name: 'phone',
      testMatch: '**/phone*.spec.ts',
      use: { viewport: PHONE_VIEWPORT, isMobile: true, hasTouch: true },
    },
  ],
});
