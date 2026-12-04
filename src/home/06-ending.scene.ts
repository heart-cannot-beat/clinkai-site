// 第 6 屏「一个点」的动效（M-06）。动法照 design/motion.md「06 结尾：一个点」的表格，没有小样：
// 0 → 0.4 MAKE IT、COUNT 两行从各自的底边升上来；0.4 → 0.6 句号从上方落下，弹一次落定，
// 地上的影子跟着变实；0.6 → 1 介绍、两个产品名、两个按钮依次出现。往回滚原样倒回去。
// 两个按钮完全没出现时藏起来（visibility: hidden），键盘聚焦不到、也点不到。
// 公式在 ending-motion.ts，这里只管写到页面上，而且只写变了的。
// 这一屏是全页最后一屏：外层的底边就是页面的底，滚到最底时进度正好是 1。
// 声音（M-10）：开着时往下滚到句号落定（0.6）响一声「叮」。这一屏的设计稿左下角没有圆点，
// 所以这里没有开关，用的是别的屏打开的那同一个声音。
// 手机上（#101，design/motion.md「手机版 · 06 结尾」）12-03 起照桌面：同一个场景、同样多的屏高，
// 画的是手机那一份（[data-phone-ending]，记号是 data-phone-ending-*）；落多高、弹多高、影子多近、
// 下面三样往上走多少按手机换算（ending-motion.ts 的 endingPhone），屏高变了重画。
import { defineScene } from '../scenes/define';
import { cueOnScroll, DOT_CLINK, inViewport, sound } from '../scenes/sound';
import {
  ENDING_CLINK,
  ENDING_DESKTOP,
  ENDING_TIMING,
  endingPhone,
  footerShown,
  lineShown,
  lineStyle,
  periodDrop,
  periodWaiting,
  shadowScale,
  shadowStrength,
} from './ending-motion';

export default defineScene(({ sticky, onProgress, layout }) => {
  const phone = layout === 'phone';
  // 桌面那一份的记号是 data-ending-*，手机那一份是 data-phone-ending-*，在 [data-phone-ending] 里
  const root = phone
    ? sticky.querySelector<HTMLElement>('[data-phone-ending]')
    : sticky;
  if (!root) throw new Error('第 6 屏的画面不全：找不到手机那一份');
  const mark = phone ? 'data-phone-ending' : 'data-ending';
  const one = (name: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(`[${mark}-${name}]`);
    if (!found) throw new Error(`第 6 屏的画面不全：找不到 ${mark}-${name}`);
    return found;
  };
  const lines = [...root.querySelectorAll<HTMLElement>(`[${mark}-line]`)];
  if (lines.length !== ENDING_TIMING.lines.length) {
    throw new Error(
      `第 6 屏的画面不全：应该有 ${ENDING_TIMING.lines.length} 行大字，找到 ${lines.length} 行`,
    );
  }
  const dot = one('dot');
  const shadow = one('shadow');
  const footer = [
    { element: one('intro'), span: ENDING_TIMING.intro },
    { element: one('products'), span: ENDING_TIMING.products },
    { element: one('actions'), span: ENDING_TIMING.actions },
  ];
  // 落多高、弹多高、影子多近、下面三样往上走多少：手机上按屏高和句号大小换算（量这一屏）
  const screen = sticky.querySelector<HTMLElement>('[data-screen]');
  const measure = () =>
    phone ? endingPhone(screen?.clientHeight ?? 0) : ENDING_DESKTOP;
  let drop = measure();
  const actions = footer[2]!.element;

  // 静态帧的样子：到了静态帧的那一刻、退回静态帧的时候原样放回去
  const moving = [
    ...lines,
    dot,
    shadow,
    ...footer.map(({ element }) => element),
  ];
  const still = new Map(
    moving.map((element) => [element, element.getAttribute('style')]),
  );
  const restore = (element: HTMLElement) => {
    const style = still.get(element);
    if (style === null || style === undefined) element.removeAttribute('style');
    else element.setAttribute('style', style);
  };

  // 上一次写到页面上的值，没变就不写
  const shown = new Map<HTMLElement, string>();
  const write = (
    element: HTMLElement,
    key: string,
    apply: (style: CSSStyleDeclaration) => void,
  ) => {
    if (shown.get(element) === key) return;
    shown.set(element, key);
    restore(element);
    if (key !== 'still') apply(element.style);
  };

  const clink = cueOnScroll(sound, { ...ENDING_CLINK, ...DOT_CLINK }, () =>
    inViewport(sticky),
  );

  let current = 0;
  const draw = (progress: number) => {
    // 两行大字
    lines.forEach((line, index) => {
      const style = lineStyle(lineShown(progress, index));
      write(line, style ? style.transform : 'still', (css) => {
        css.transform = style!.transform;
        css.setProperty('clip-path', style!.clipPath);
      });
    });

    // 句号和它的影子。句号还没开始落时连影子一起藏着
    const waiting = periodWaiting(progress);
    const offset = periodDrop(progress, drop);
    write(
      dot,
      waiting ? 'waiting' : offset === 0 ? 'still' : `${offset}`,
      (css) => {
        if (waiting) css.visibility = 'hidden';
        else {
          css.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
          css.willChange = 'transform';
        }
      },
    );
    const strength = waiting ? 0 : shadowStrength(offset, drop.shadowReach);
    write(shadow, strength === 1 ? 'still' : `${strength}`, (css) => {
      css.opacity = String(strength);
      css.transform = `scale(${shadowScale(strength).toFixed(4)})`;
    });

    // 下面三样：淡入、往上走一点。完全没出现时藏起来，按钮因此聚焦不到、点不到
    for (const { element, span } of footer) {
      const amount = footerShown(progress, span);
      const key =
        amount === 1 ? 'still' : amount === 0 ? 'hidden' : `${amount}`;
      write(element, key, (css) => {
        if (amount === 0) {
          css.visibility = 'hidden';
          return;
        }
        css.opacity = String(amount);
        css.transform = `translate3d(0, ${((1 - amount) * drop.footerRise).toFixed(2)}px, 0)`;
      });
    }
    // 按钮藏起来的那一刻，焦点要是正在按钮上，挪回页面上（不然焦点停在看不见的地方）
    const focused = sticky.ownerDocument.activeElement as HTMLElement | null;
    if (
      actions.style.visibility === 'hidden' &&
      focused &&
      actions.contains(focused)
    ) {
      focused.blur();
    }
  };

  onProgress((progress) => {
    // 句号落定响一声。要量固定层在不在窗口里（只在开着声音、正好滚过的那一下才量），放在改样式之前
    clink(progress);
    current = progress;
    draw(progress);
  });

  // 手机上屏高变了（转屏、窗口拉高拉矮）：落多高跟着屏高，重画一遍
  const view = sticky.ownerDocument.defaultView;
  const remeasure = () => {
    drop = measure();
    shown.clear();
    draw(current);
  };
  if (phone) view?.addEventListener('resize', remeasure);

  // 退回静态帧：全部放回静态帧的样子
  return () => {
    view?.removeEventListener('resize', remeasure);
    for (const element of moving) restore(element);
  };
});
