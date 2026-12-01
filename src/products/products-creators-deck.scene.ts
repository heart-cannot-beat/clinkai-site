// 产品页第 3 屏（ClinkAI Creators）的动效（#56）：四个位置是四步，每隔 5.41 秒所有人往前走一步，
// 八位达人轮流。按时间自己播，不绑滚动进度：骨架给一个这一屏自己的钟（src/scenes/clock.ts），
// 这一屏六成进了视口开始走，不在视口里、页面不可见、按了暂停时停住，回来接着走。
// 每一帧什么样由 creators-deck.ts 按时间算；这里只管把它写到页面上，并且只写变了的。
//
// 另外两件事：
// - 图片：后四位达人的卡片在静态帧里没有（ProductsCreatorsScreen.astro 把它们放在 <template> 里，
//   不渲染、不下载），钟开始走的时候才放进来、图改成立即加载（预取），
//   记下每张图是这一屏的哪个时刻到的。轮到谁进场而他的图还没到，这一步位置 0 先空着。
// - 暂停：右上角的按钮位里放一个按钮，平时看不见，键盘聚焦到它时才显示。
import { CREATORS_DECK_LIVE_LABEL } from '../data/products';
import { defineClockScene } from '../scenes/define';
import {
  createDeckSchedule,
  DECK_CREATORS,
  DECK_PLACES,
  deckCardStyle,
  deckFrame,
} from './creators-deck';
import {
  mountScreenControls,
  need,
  restoreAttribute,
  StyleWriter,
  whenImageReady,
} from './stage';

const round = (value: number, digits = 3) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

/** 一张卡片上会改的东西 */
interface CardParts {
  card: StyleWriter;
  tag: StyleWriter;
  handle: StyleWriter;
  row: StyleWriter;
  shot: StyleWriter;
  step: HTMLElement;
  status: HTMLElement;
  statusText: HTMLElement;
  /** 静态帧里的字和状态，退回去时放回去 */
  still: { step: string; status: string; statusText: string };
  shown: { words: number };
}

function partsOf(card: HTMLElement): CardParts {
  const find = (selector: string, what: string) =>
    need(card.querySelector<HTMLElement>(selector), what);
  const step = find('[data-deck-step]', '卡片上的步骤');
  const status = find('.status-tag', '卡片上的状态');
  const statusText = find('[data-status-text]', '卡片上的状态文字');
  return {
    card: new StyleWriter(card),
    tag: new StyleWriter(find('[data-deck-tag]', '卡片上的账号名那一块')),
    handle: new StyleWriter(find('[data-deck-handle]', '卡片上的账号名')),
    row: new StyleWriter(find('[data-deck-row]', '卡片上的步骤那一行')),
    shot: new StyleWriter(find('img', '卡片里的画面')),
    step,
    status,
    statusText,
    still: {
      step: step.textContent ?? '',
      status: status.className,
      statusText: statusText.textContent ?? '',
    },
    shown: { words: -1 },
  };
}

export default defineClockScene(({ sticky, clock }) => {
  const deck = need(
    sticky.querySelector<HTMLElement>('[data-deck]'),
    '达人卡片那一块',
  );
  const template = need(
    deck.querySelector<HTMLTemplateElement>('template[data-deck-waiting]'),
    '后四位达人的卡片',
  );

  // 后四位的卡片先做出来（属于这个页面，但还没放进去：延迟加载的图不会下载），
  // 钟开始走的时候才放进来（排在静态帧那四张后面）。和静态帧的四张按达人的出场顺序排好
  const added = [
    ...(
      deck.ownerDocument.importNode(template.content, true) as DocumentFragment
    ).children,
  ] as HTMLElement[];
  const cards: HTMLElement[] = [];
  for (const card of [
    ...deck.querySelectorAll<HTMLElement>('[data-deck-card]'),
    ...added,
  ]) {
    cards[Number(card.dataset.deckCard)] = card;
  }
  if (
    cards.length !== DECK_CREATORS.length ||
    DECK_CREATORS.some((_, index) => !cards[index])
  ) {
    added.forEach((card) => card.remove());
    throw new Error('第 3 屏的卡片不全：八位达人每人要有一张');
  }
  let parts: CardParts[];
  try {
    parts = cards.map(partsOf);
  } catch (error) {
    added.forEach((card) => card.remove());
    throw error;
  }

  // ---- 图片：每位达人的图什么时候到（这一屏自己的时间）。静态帧里那四位一开始就算到了 ----
  const readyAt = cards.map((card): number | undefined =>
    added.includes(card) ? undefined : -Infinity,
  );
  const waitingImages = added.map((card) => card.querySelector('img')!);
  added.forEach((card, n) => {
    const index = cards.indexOf(card);
    whenImageReady(waitingImages[n]!, () => {
      readyAt[index] = clock.time;
    });
  });
  // 开始走的时候预取：后四位的卡片放进来，图改成立即加载。在那之前一张都不下载
  clock.onStart(() => {
    for (const image of waitingImages) image.loading = 'eager';
    deck.append(...added);
  });
  const schedule = createDeckSchedule((creator) => readyAt[creator]);

  // ---- 写到页面上 ----
  clock.onFrame((time) => {
    deckFrame(schedule, time).forEach((frame, index) => {
      const part = parts[index]!;
      const style = deckCardStyle(frame.pose);
      part.card.set('width', style.width);
      part.card.set('height', style.height);
      part.card.set('transform', style.transform);
      part.card.set('filter', style.filter);
      part.card.set(
        'opacity',
        frame.opacity >= 1 ? '' : String(round(frame.opacity)),
      );
      part.card.set('z-index', String(frame.z));
      part.tag.set('left', `${round(frame.tag.left, 2)}px`);
      part.tag.set('top', `${round(frame.tag.top, 2)}px`);
      part.handle.set('font-size', `${round(frame.tag.fontSize, 2)}px`);
      part.row.set(
        'opacity',
        frame.rowOpacity >= 1 ? '' : String(round(frame.rowOpacity)),
      );
      part.shot.set(
        'transform',
        frame.push === 1 ? '' : `scale(${round(frame.push, 4)})`,
      );
      if (part.shown.words !== frame.words) {
        const place = DECK_PLACES[frame.words]!;
        part.step.textContent = place.step;
        part.status.classList.remove('ok', 'wait', 'unknown');
        part.status.classList.add(place.status);
        part.statusText.textContent = place.statusLabel;
        part.shown.words = frame.words;
      }
    });
  });

  // ---- 读屏：动效版的说明 ----
  const stillLabel = deck.getAttribute('aria-label');
  deck.setAttribute('aria-label', CREATORS_DECK_LIVE_LABEL);

  // ---- 暂停按钮 ----
  const unmountControls = mountScreenControls(sticky, clock);

  // 退回静态帧：放进来的四张拿掉，静态帧那四张的样式、字放回去
  return () => {
    unmountControls();
    restoreAttribute(deck, 'aria-label', stillLabel);
    added.forEach((card) => card.remove());
    parts.forEach((part, index) => {
      if (added.includes(cards[index]!)) return;
      for (const writer of [
        part.card,
        part.tag,
        part.handle,
        part.row,
        part.shot,
      ]) {
        writer.restore();
      }
      part.step.textContent = part.still.step;
      part.status.className = part.still.status;
      part.statusText.textContent = part.still.statusText;
    });
  };
});
