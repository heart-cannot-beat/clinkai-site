// 滚动场景的退路和手机的界线（design/motion.md「通用规则」，12-02 改过「退路」和「手机的界线」两条）：
// - 窗口 767 以下按手机稿排（design/screens-mobile/），按 motion.md「手机版」一节动；
// - 768 以上照原来的做法（1440 画布等比缩放），其中主要靠手指操作、没有悬停的设备（平板、横过来的大手机）
//   照旧显示静态帧；
// - 系统开了「减少动态效果」、微信内置浏览器（不管多宽）、没开脚本：不加载 GSAP，每屏显示静态帧
//   （767 以下是 screens-mobile/ 那一帧）。
// 规则只写在这一个文件里。用它的有两处：画出第一帧之前跑的内联脚本（boot.ts），
// 和之后加载的场景运行时（start.ts）。两处的判断必须一样，mode.test.ts 会比对。

/** 系统开了「减少动态效果」 */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * 手机的排法：窗口 767 以下（12-02 起，design/README.md「手机上的通用规则」第 1 条）。
 * 页面的样式、场景用哪套位置、视频播不播都按这一条分。
 */
export const PHONE_LAYOUT_QUERY = '(max-width: 767px)';

/**
 * 768 以上、主要靠手指操作、没有悬停的设备：平板和横过来的大手机。
 * 它们按桌面的画布排，但不放动效，照旧显示静态帧（11-29 定的界线，12-02 只把 767 以下拿了出去）。
 */
export const TOUCH_WIDE_QUERY =
  '(min-width: 768px) and (hover: none) and (pointer: coarse)';

/** 命中就显示静态帧的媒体查询。微信要看浏览器标识，媒体查询表达不了，另算 */
export const STATIC_QUERY = `${REDUCED_MOTION_QUERY}, ${TOUCH_WIDE_QUERY}`;

/** 微信内置浏览器（手机和电脑上的都算，企业微信也带这一段） */
export const WECHAT_USER_AGENT = /MicroMessenger/i;

/** motion：放动效（要不要 GSAP 看这一页的场景）。static：不加载，显示静态帧 */
export type SceneMode = 'motion' | 'static';

/** phone：767 以下，按手机稿排、按「手机版」动。desktop：768 以上，1440 的画布 */
export type SceneLayout = 'phone' | 'desktop';

/** 记在 <html> 上的属性。样式靠它决定外层要不要撑高、里面那层要不要固定 */
export const SCENE_MODE_ATTRIBUTE = 'data-scene-mode';

/** 1440×900 的画布放进一个屏高的固定层时的缩放比例，记在 <html> 上 */
export const SCENE_SCALE_PROPERTY = '--scene-scale';

/**
 * 画布要盖满固定层，在 --scene-scale 之外还得再放大几倍：「盖满」的比例 ÷「放得下」的比例。
 * 屏幕正好 16:10 时是 1。第 2、3 屏的图片墙按它放大（src/wall/WallCover.astro，最多 1.25 倍）。
 */
export const SCENE_COVER_PROPERTY = '--scene-cover';

export interface SceneEnvironment {
  /** STATIC_QUERY 命中了没有 */
  staticMedia: boolean;
  /** 浏览器标识（navigator.userAgent） */
  userAgent: string;
}

export function resolveSceneMode(environment: SceneEnvironment): SceneMode {
  return environment.staticMedia ||
    WECHAT_USER_AGENT.test(environment.userAgent)
    ? 'static'
    : 'motion';
}

/** PHONE_LAYOUT_QUERY 命中了没有 → 用哪一套排法 */
export function resolveSceneLayout(phoneMedia: boolean): SceneLayout {
  return phoneMedia ? 'phone' : 'desktop';
}
