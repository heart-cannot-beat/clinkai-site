// 第 3 屏「测试，和下一轮：一张」的动效（M-04）。动法照 design/motion.md 这一屏的两张表格，没有小样：
// 第 1 拍（0 → 0.45）整面墙去色变暗 → 墙右下的钴蓝横幅从原位被抽出来，歪 2 度放大成大卡片 → 「胜出」，计数 40 → 1；
// 0.45 → 0.5 停一下；第 2 拍（0.5 → 0.95）灰墙淡出 → 大卡片转正、缩到左边 → 箭头，8 张新版本依次长出来，计数 1 → 8；
// 0.95 → 1 停住。往回滚原样倒回去。
// 每样东西在哪、多透明、计数到几，公式在 winner-motion.ts；这里只管写到页面上，而且只写变了的。
// 两拍的静态帧（0.45 和 1）上，每样东西都放回静态帧的样式，和截图对比的那两帧一样。
// 左下角圆点换成全站同一个声音开关（M-10）；这一屏不响。
import { SOUND_TOGGLE_LABEL } from '../data/site';
import { defineScene } from '../scenes/define';
import { mountSoundToggle, sound } from '../scenes/sound';
import {
  brandShift,
  cardStyles,
  growthOrder,
  opacityValue,
  revealStyles,
  wallStyles,
  winnerFrame,
  type Box,
  type CounterText,
  type InlineStyles,
  type Reveal,
  type WinnerPlan,
} from './winner-motion';

type State = 'still' | 'hidden' | 'moving';

/**
 * 一个元素上由场景写的内联样式：记着静态帧的 style 属性，只在值变了的时候写，
 * 回到静态帧（still）时把 style 属性原样放回去。
 */
function inline(element: HTMLElement) {
  const still = element.getAttribute('style');
  const written = new Map<string, string>();
  let state: State = 'still';

  const restore = () => {
    if (still === null) element.removeAttribute('style');
    else element.setAttribute('style', still);
    written.clear();
  };
  const write = (styles: InlineStyles) => {
    for (const [property, value] of Object.entries(styles)) {
      if (written.get(property) === value) continue;
      element.style.setProperty(property, value);
      written.set(property, value);
    }
  };
  const enter = (next: State) => {
    if (state === next) return false;
    restore();
    state = next;
    return true;
  };

  return {
    still() {
      enter('still');
    },
    hidden() {
      if (enter('hidden')) write({ visibility: 'hidden' });
    },
    moving(styles: InlineStyles) {
      enter('moving');
      write(styles);
    },
    reset() {
      restore();
      state = 'still';
    },
  };
}

type Inline = ReturnType<typeof inline>;

/** 只改透明度：不透明就是静态帧的样子 */
function fade(target: Inline, value: number) {
  if (value >= 1) target.still();
  else target.moving({ opacity: opacityValue(value) });
}

function show(target: Inline, pose: Reveal) {
  if (pose.state === 'still') target.still();
  else if (pose.state === 'hidden') target.hidden();
  else target.moving(revealStyles(pose));
}

const px = (
  element: HTMLElement,
  property: 'left' | 'top' | 'width' | 'height',
) => {
  const value = Number.parseFloat(element.style[property]);
  if (!Number.isFinite(value)) {
    throw new Error(`第 3 屏有一张小图的位置读不出来：${element.outerHTML}`);
  }
  return value;
};

const boxOf = (element: HTMLElement): Box => ({
  left: px(element, 'left'),
  top: px(element, 'top'),
  width: px(element, 'width'),
  height: px(element, 'height'),
});

export default defineScene(({ sticky, onProgress }) => {
  const one = <T extends Element = HTMLElement>(
    root: ParentNode,
    selector: string,
  ): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`第 3 屏的画面不全：找不到 ${selector}`);
    return found;
  };

  const first = one(sticky, '[data-screen="03-winner"]');
  const second = one(sticky, '[data-screen="03b-next-round"]');
  const firstDot = one(first, '[data-sound-dot]');
  const secondDot = one(second, '[data-sound-dot]');

  // 第 1 拍：墙、墙里那张横幅、抽出来的卡片和里面的东西
  const wall = one(first, '[data-gray-wall]');
  const cover = wall.parentElement!;
  const winnerTile = one(first, '[data-winner-tile]');
  const card = one(first, '[data-winner-card]');
  const part = (root: ParentNode, name: string) =>
    one(root, `[data-card-part="${name}"]`);
  const brand = part(card, 'brand');

  // 第 2 拍：左边那一张、两行说明、箭头、8 张新版本
  const nextCard = one(second, '[data-next-card]');
  const nextBrand = part(nextCard, 'brand');
  const tiles = [...one(second, '[data-next-tiles]').children] as HTMLElement[];

  // 计数块只用第 1 拍的那一个（第 2 拍的那个在动效里藏着，样式表里写的），字由这里换
  const counterOf = (screen: HTMLElement) => {
    const value = one(screen, '[data-counter-value]');
    const block = value.closest<HTMLElement>('section')!;
    return {
      block,
      label: one(block, 'h2'),
      value,
      lines: [...block.querySelectorAll<HTMLElement>('[data-counter-line]')],
    };
  };
  const counter = counterOf(first);
  const readText = (found: ReturnType<typeof counterOf>): CounterText => ({
    label: found.label.textContent?.trim() ?? '',
    value: Number(found.value.textContent),
    lines: [
      found.lines[0]?.textContent ?? '',
      found.lines[1]?.textContent ?? '',
    ],
  });
  const wallCounter = JSON.parse(
    winnerTile.dataset.wallCounter ?? 'null',
  ) as CounterText | null;
  if (!wallCounter || counter.lines.length !== 2 || tiles.length === 0) {
    throw new Error(
      '第 3 屏的画面不全：找不到计数块、墙里的横幅或第 2 拍的小图',
    );
  }

  const plan: WinnerPlan = {
    tile: boxOf(one(winnerTile, '[style]')),
    counter: {
      wall: wallCounter,
      test: readText(counter),
      next: readText(counterOf(second)),
    },
    order: growthOrder(tiles.map(boxOf)),
  };

  // 静态帧的字，退回静态帧时原样放回去（连 HTML 里的空白一起）
  const stillText = readText(counter);
  const stillDigits = String(stillText.value).length;
  const stillStrings = [counter.label, counter.value, ...counter.lines].map(
    (element) => element.textContent,
  );

  const targets = {
    wall: inline(wall),
    winnerTile: inline(winnerTile),
    card: inline(card),
    mute: inline(part(card, 'mute')),
    city: inline(part(card, 'city')),
    product: inline(part(card, 'product')),
    brand: inline(brand),
    tag: inline(one(brand, '.example-tag')),
    badge: inline(part(card, 'badge')),
    nextCard: inline(nextCard),
    roundOne: inline(one(second, '[data-round="1"]')),
    arrow: inline(one(second, '[data-next-arrow]')),
    roundTwo: inline(one(second, '[data-round="2"]')),
    tiles: tiles.map(inline),
    block: inline(counter.block),
    label: inline(counter.label),
    lines: counter.lines.map(inline),
  };
  const cardParts = [
    targets.card,
    targets.mute,
    targets.city,
    targets.product,
    targets.brand,
    targets.tag,
    targets.badge,
  ];

  // 页面量得到的两个数：墙那一层多放大几倍（窗口变了重新量），品牌那一行缩小时字要挪多少（第一次缩的时候量）
  const view = sticky.ownerDocument.defaultView;
  const readCover = () => {
    const matrix = view?.getComputedStyle(cover).transform ?? '';
    const scale = Number(/^matrix\(([^,]+),/.exec(matrix)?.[1]);
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
  };
  let measure = { cover: readCover(), brandShift: 0 };
  let brandMeasured = false;

  let shown: CounterText = stillText;
  let last = 0;

  const render = (progress: number) => {
    last = progress;
    if (!brandMeasured && progress >= 0.5) {
      measure = {
        ...measure,
        brandShift: brandShift(brand.offsetHeight, nextBrand.offsetHeight),
      };
      brandMeasured = true;
    }
    const frame = winnerFrame(plan, progress, measure);

    // 墙
    if (frame.wall.state === 'moving')
      targets.wall.moving(wallStyles(frame.wall));
    else if (frame.wall.state === 'hidden') targets.wall.hidden();
    else targets.wall.still();
    if (frame.winnerInWall) targets.winnerTile.still();
    else targets.winnerTile.hidden();

    // 第 1 拍的卡片
    if (frame.card.state === 'moving') {
      const styles = cardStyles(frame.card);
      targets.card.moving(styles.card);
      targets.mute.moving(styles.mute);
      targets.city.moving(styles.city);
      targets.product.moving(styles.product);
      targets.brand.moving(styles.brand);
      targets.tag.moving(styles.tag);
      targets.badge.moving(styles.badge);
    } else {
      for (const target of cardParts.slice(1)) target.still();
      if (frame.card.state === 'hidden') targets.card.hidden();
      else targets.card.still();
    }

    // 第 2 拍
    show(targets.nextCard, frame.nextCard);
    show(targets.roundOne, frame.roundOne);
    show(targets.arrow, frame.arrow);
    show(targets.roundTwo, frame.roundTwo);
    frame.tiles.forEach((pose, index) => show(targets.tiles[index]!, pose));

    // 计数块：字变了才换；数字的位数变了，右边两行跟着挪（CounterBlock 的 --digits）
    const { counter: text } = frame;
    if (text.label !== shown.label) counter.label.textContent = text.label;
    if (text.value !== shown.value)
      counter.value.textContent = String(text.value);
    text.lines.forEach((line, index) => {
      if (line !== shown.lines[index]) counter.lines[index]!.textContent = line;
    });
    shown = text;
    // 和静态帧一样的时候（位数一样、不透明）把样式原样放回去，静态帧那两拍的 HTML 和接入前一字不差
    const digits = String(text.value).length;
    if (digits === stillDigits) targets.block.still();
    else targets.block.moving({ '--digits': String(digits) });
    fade(targets.label, text.labelOpacity);
    for (const line of targets.lines) fade(line, text.linesOpacity);
  };

  onProgress(render);

  const onResize = () => {
    measure = { ...measure, cover: readCover() };
    render(last);
  };
  view?.addEventListener('resize', onResize);

  // 声音开关：和首屏是同一个；这一屏是重复出现的那几个之一，对读屏隐藏、不进 Tab 顺序。
  // 第 2 拍整层叠在第 1 拍上面，第 1 拍的角落点不到，所以开关接在第 2 拍的圆点上
  // （那个圆点在动效里本来就藏着，见 WinnerScene.astro）；第 1 拍的圆点同时藏起来，只画一个点。
  // 放在最后：前面哪一步出错，就不会留下一个没人拿掉的开关
  const unmountToggle = mountSoundToggle(secondDot, sound, SOUND_TOGGLE_LABEL, {
    decorative: true,
  });
  firstDot.hidden = true;

  // 退回静态帧：样式、计数块的字都放回去，开关换回圆点
  return () => {
    unmountToggle();
    firstDot.hidden = false;
    view?.removeEventListener('resize', onResize);
    for (const target of Object.values(targets).flat()) target.reset();
    [counter.label, counter.value, ...counter.lines].forEach(
      (element, index) => {
        element.textContent = stillStrings[index] ?? '';
      },
    );
  };
});
