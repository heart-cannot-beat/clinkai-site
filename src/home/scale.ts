// 整页按宽度缩放的内联脚本：首页（HomeScale.astro）和子页面（CanvasLayout.astro）都用这一段。
// 768 以上，每一屏 1440×900 的画布按「页面宽度 ÷ 1440」整体等比缩放（Screen.astro 读 --home-scale）。
// 767 以下按手机稿排（P-02，design/screens-mobile/），不缩放：不写 --home-scale，
// 窗口从桌面拉窄到手机时把它拿掉，拉宽回来再算。
// 只在构建时用：页面里放的是这段文字，免得它被打进浏览器加载的脚本里。
import { PHONE_LAYOUT_QUERY } from '../scenes/mode';

/** 设计稿画布的宽度 */
const CANVAS_WIDTH = 1440;

/** 缩放比例记在 <html> 上的这个变量里 */
export const HOME_SCALE_PROPERTY = '--home-scale';

export const homeScaleScript = `(function () {
  var root = document.documentElement;
  var phone = window.matchMedia(${JSON.stringify(PHONE_LAYOUT_QUERY)});
  var fit = function () {
    if (phone.matches) root.style.removeProperty('${HOME_SCALE_PROPERTY}');
    else root.style.setProperty('${HOME_SCALE_PROPERTY}', String(root.clientWidth / ${CANVAS_WIDTH}));
  };
  fit();
  // 页面宽度变了（改窗口大小、滚动条出现）就重算
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(root);
  else window.addEventListener('resize', fit);
})();`;
