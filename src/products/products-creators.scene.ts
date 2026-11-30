// 产品页第 3 屏（ClinkAI Creators，星图）的动效（M-09）。画面在 ProductsCreatorsScreen.astro，
// 动法照 design/motion.md 末尾「第 3 屏 ClinkAI Creators：星图」和小样 design/motion/creators-prototype/。
// 滚动驱动的进场（轨道画出来、达人一圈圈往里走）按进度算，往回滚原样倒回去；
// 一直在动的那部分（小星转、星空闪、达人轻摆、作品回到品牌、鼠标偏转）只在这一屏在视口里时跑。
// 数和公式在 star-map.ts、star-map-motion.ts，写到页面上的是 star-map-stage.ts。
import { defineScene } from '../scenes/define';
import { browserEnvironment, mountStarMap } from './star-map-stage';

export default defineScene(({ sticky, onProgress }) => {
  const stage = mountStarMap(
    sticky,
    browserEnvironment(sticky.ownerDocument.defaultView ?? window),
  );
  onProgress((progress) => stage.setProgress(progress));
  return () => stage.destroy();
});
