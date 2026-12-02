import { describe, expect, it } from 'vitest';
import { sceneBootScript } from './boot';
import {
  PHONE_LAYOUT_QUERY,
  resolveSceneLayout,
  resolveSceneMode,
  SCENE_COVER_PROPERTY,
  SCENE_MODE_ATTRIBUTE,
  SCENE_SCALE_PROPERTY,
  STATIC_QUERY,
  type SceneLayout,
  type SceneMode,
} from './mode';
import {
  DESKTOP,
  type FakeDevice,
  matchesQuery,
  PHONE,
  runBootScript,
  TABLET,
  WECHAT_IPHONE,
  WECHAT_WINDOWS,
} from './test-helpers';

// 运行时的判断（start.ts 就是这么接的）
const runtimeMode = (device: FakeDevice) =>
  resolveSceneMode({
    staticMedia: matchesQuery(STATIC_QUERY, device),
    userAgent: device.userAgent,
  });

// 内联脚本的判断（画出第一帧之前）
const bootMode = (device: FakeDevice) =>
  runBootScript(device).root.getAttribute(SCENE_MODE_ATTRIBUTE);

// 排法：767 以下是手机（design/README.md「手机上的通用规则」第 1 条）
const layout = (device: FakeDevice) =>
  resolveSceneLayout(matchesQuery(PHONE_LAYOUT_QUERY, device));

// design/motion.md「通用规则」12-02 改过的两条：767 以下按「手机版」动；768 以上的手指设备、
// 微信（不管多宽）、「减少动态效果」显示静态帧
const CASES: [string, FakeDevice, SceneMode, SceneLayout][] = [
  ['桌面浏览器', DESKTOP, 'motion', 'desktop'],
  ['桌面，窗口正好 768 宽', { ...DESKTOP, width: 768 }, 'motion', 'desktop'],
  [
    '桌面，系统开了「减少动态效果」',
    { ...DESKTOP, reducedMotion: true },
    'static',
    'desktop',
  ],
  [
    '桌面，窗口拉窄到 767：按手机动',
    { ...DESKTOP, width: 767 },
    'motion',
    'phone',
  ],
  ['手机竖屏：按手机动', PHONE, 'motion', 'phone'],
  ['360 宽的手机', { ...PHONE, width: 360, height: 780 }, 'motion', 'phone'],
  [
    '手机竖屏，系统开了「减少动态效果」',
    { ...PHONE, reducedMotion: true },
    'static',
    'phone',
  ],
  [
    '手机横屏（844 宽，手指操作）：桌面的画布、静态帧',
    { ...PHONE, width: 844, height: 390 },
    'static',
    'desktop',
  ],
  ['767 宽的手指设备：按手机动', { ...PHONE, width: 767 }, 'motion', 'phone'],
  ['768 宽的手指设备：静态帧', { ...PHONE, width: 768 }, 'static', 'desktop'],
  ['平板', TABLET, 'static', 'desktop'],
  [
    '电脑上的微信内置浏览器',
    { ...DESKTOP, userAgent: WECHAT_WINDOWS },
    'static',
    'desktop',
  ],
  [
    '手机上的微信内置浏览器',
    { ...PHONE, userAgent: WECHAT_IPHONE },
    'static',
    'phone',
  ],
];

describe('退路：什么时候显示静态帧', () => {
  it.each(CASES)('%s', (_name, device, expected) => {
    expect(runtimeMode(device)).toBe(expected);
  });

  it.each(CASES)('内联脚本和运行时判断一致：%s', (_name, device, expected) => {
    expect(bootMode(device)).toBe(expected);
  });

  it.each(CASES)('排法：%s', (_name, device, _mode, expected) => {
    expect(layout(device)).toBe(expected);
  });
});

describe('画出第一帧之前跑的内联脚本', () => {
  it('一页有好几个场景时只有第一段起作用，不改已经定下的结果', () => {
    const { root } = runBootScript({ ...DESKTOP, reducedMotion: true });
    expect(root.getAttribute(SCENE_MODE_ATTRIBUTE)).toBe('static');

    runBootScript(DESKTOP, root);

    expect(root.getAttribute(SCENE_MODE_ATTRIBUTE)).toBe('static');
  });

  it('把画布的缩放比例记在 <html> 上：「宽 ÷ 1440」和「高 ÷ 900」里小的那个，窗口大小变了跟着改', () => {
    const { root, resize } = runBootScript(DESKTOP);
    const scale = () =>
      Number(root.style.getPropertyValue(SCENE_SCALE_PROPERTY));

    expect(scale()).toBe(1);

    // 比 16:10 宽：高度先顶到头
    resize(1920, 1080);
    expect(scale()).toBeCloseTo(1.2);

    // 比 16:10 窄：宽度先顶到头
    resize(1200, 900);
    expect(scale()).toBeCloseTo(1200 / 1440);
  });

  it('盖满固定层还得再放大几倍也记在 <html> 上：大的比例 ÷ 小的比例，16:10 是 1', () => {
    const { root, resize } = runBootScript(DESKTOP);
    const cover = () =>
      Number(root.style.getPropertyValue(SCENE_COVER_PROPERTY));

    expect(cover()).toBe(1);

    // 工单里的例子：1920×1080 下约 1.11
    resize(1920, 1080);
    expect(cover()).toBeCloseTo(1.111, 3);

    // 比 16:10 窄：上下留边，同样按比例算
    resize(1200, 900);
    expect(cover()).toBeCloseTo(1.2);

    // 带鱼屏：这里不封顶，最多 1.25 是图片墙自己的规则（src/wall/WallCover.astro）
    resize(2560, 1080);
    expect(cover()).toBeCloseTo(2560 / 1440 / 1.2);

    // 窗口高度是 0（藏起来的框架）：不除以 0
    resize(1440, 0);
    expect(cover()).toBe(1);
  });

  it('不引任何在线地址', () => {
    expect(sceneBootScript).not.toMatch(/https?:|\/\//);
  });
});
