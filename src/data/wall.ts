// 首页版本墙那一屏的文字，照抄 design/copy.md。
// 数字不写在这里：版本数从版本墙的数据里数（src/wall/）。

// ---------- 02 版本墙 · 自己翻新（W-01，#54） ----------
// 静态帧（src/home/WallRenewScreen.astro）和动效（src/home/02-wall-renew.scene.ts）共用这一份。

/** 计数块第一行，一直不变 */
export const RENEW_COUNTER_LABEL = '03 / 广告投放';

/** 大数字右边第一行：大数字是轮数 */
export const RENEW_COUNTER_UNIT = '轮';

/** 第二行，进场时：N 从墙的数据里数，跟着进场数到 40 */
export function renewVersionsCaption(versions: number): string {
  return `${versions} 个版本，同一个创意 · 示例`;
}

/** 第二行，第一次翻新开始以后一直是这一句；静态帧里也是这一句 */
export const RENEW_ROUNDS_CAPTION = '每一轮的结果，都喂给下一轮 · 示例';

/** 静态帧是第 1 轮翻到第 2 轮的中途，轮数写 2（design/wall/rounds.json 的 stillFrame） */
export const RENEW_STILL_ROUND = 2;

/** 暂停按钮的无障碍名称：按下前、按下后 */
export const RENEW_PAUSE_LABEL = '暂停墙的动画';
export const RENEW_RESUME_LABEL = '继续播放';

/** 动效版的无障碍说明。{versions} 换成数出来的版本数（现在是 40） */
const LIVE_LABEL =
  '示例：同一个降噪耳机广告创意的 {versions} 个版本铺成一面墙。其中一个胜出以后，其余的从它身边开始依次翻面，变成从它长出来的新版本，轮数加一，然后再选出一个、再翻';

export function renewLiveLabel(versions: number): string {
  return LIVE_LABEL.replace('{versions}', String(versions));
}

/** 静态帧的无障碍说明 */
export const RENEW_STILL_LABEL =
  '示例：同一面广告墙正在翻面。第 1 轮赢的那张留在原位，离它近的已经翻成从它长出来的新版本，中间一圈正在翻，最远的还是上一轮的样子';

// ---------- 02 出素材 · 铺满（旧的第 2 屏，W-01 拿掉） ----------

export const WALL_COUNTER_LABEL = '03 / 广告投放 · 出素材';

/** 数字右边的两行说明 */
export function wallCounterLines(
  languages: number,
  sizes: number,
): readonly [string, string] {
  return ['个版本，同一个创意', `${languages} 种语言 · ${sizes} 种尺寸 · 示例`];
}
