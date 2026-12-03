// 产品页第 3 屏（ClinkAI Creators）的动效（#56）：四个位置是四步，每隔 5.41 秒所有人往前走一步，
// 八位达人轮流。按时间自己播，不绑滚动进度：骨架给一个这一屏自己的钟（src/scenes/clock.ts），
// 这一屏六成进了视口开始走，不在视口里、页面不可见、按了暂停时停住，回来接着走。
// 每一帧什么样由 creators-deck.ts 按时间算；这里只管把它写到页面上，并且只写变了的。
//
// 另外几件事：
// - 图片：后四位达人的卡片在静态帧里没有（ProductsCreatorsScreen.astro 把它们放在 <template> 里，
//   不渲染、不下载），钟开始走的时候才放进来、图改成立即加载（预取），
//   记下每张图是这一屏的哪个时刻到的。轮到谁进场而他的图还没到，这一步位置 0 先空着。
// - 两个画面（#78）：每张卡片只露着一个画面，另一个在卡片自己的 <template data-deck-later> 里。
//   平时的内容在钟开始走的时候放进来（静态帧里只有 @slowpour.sunday 露的是带货作品，她离开以后再进场要用）；
//   带货作品在 TA 走到位置 2 的时候放进来（预取）。走到「收作品」时两层一起往上滑。
// - @meili.mornings 的带货作品是视频 creator-dew：走到位置 2 时开始加载；滑上来的那一刻从头播；
//   离开以后停下、回到开头；这一屏的钟停住（暂停、看不见、页面不可见）时也停，接着走时从停下的地方接着播。
// - 暂停：左下角圆点右边一直看得见的暂停键（#70）。
//
// 手机上（P-02，design/motion.md「手机版 · 产品页第 3 屏」）照桌面每 5410ms 走一步，只换四个位置：
// 用的是手机那一份卡片（[data-phone-deck]），位置、进场、离开、字的位置按 creators-deck.ts 的 DECK_PHONE 算，
// 「步骤加状态」那一行的字号跟着位置变；暂停键在整页一个的圆点旁边。
import { CREATORS_DECK_LIVE_LABEL } from '../data/products';
import { measuredShortness } from '../phone/short';
import { defineClockScene } from '../scenes/define';
import {
  createDeckSchedule,
  DECK_CREATORS,
  DECK_DESKTOP,
  deckPhoneGeometry,
  DECK_PLACES,
  DECK_PREFETCH_PLACE,
  deckFrame,
  deckShotOffsets,
  deckShotTransform,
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
  /** 两个画面外面那一层：推近 */
  shots: StyleWriter;
  /** 两个画面：往上、往下错开 */
  daily: StyleWriter;
  work: StyleWriter;
  /** 静态帧里没露着的那个画面：从 <template> 里做出来了，还没放进卡片 */
  later: HTMLElement;
  laterAdded: boolean;
  /** 带货作品是视频的（@meili.mornings） */
  video: HTMLVideoElement | null;
  /** 带货作品露出来了（滑上来以后、离开之前）：视频该在播 */
  workUp: boolean;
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
  const shots = find('[data-deck-shots]', '卡片里的画面那一层');
  const shown = find(
    '[data-deck-shots] > [data-deck-shot]',
    '卡片里露着的画面',
  );
  const template = need(
    shots.querySelector<HTMLTemplateElement>(':scope > template'),
    '卡片里的另一个画面',
  );
  const later = need(
    card.ownerDocument.importNode(template.content, true)
      .firstElementChild as HTMLElement | null,
    '卡片里的另一个画面',
  );
  const daily = shown.dataset.deckShot === 'daily' ? shown : later;
  const work = daily === shown ? later : shown;
  const step = find('[data-deck-step]', '卡片上的步骤');
  const status = find('.status-tag', '卡片上的状态');
  const statusText = find('[data-status-text]', '卡片上的状态文字');
  return {
    card: new StyleWriter(card),
    tag: new StyleWriter(find('[data-deck-tag]', '卡片上的账号名那一块')),
    handle: new StyleWriter(find('[data-deck-handle]', '卡片上的账号名')),
    row: new StyleWriter(find('[data-deck-row]', '卡片上的步骤那一行')),
    shots: new StyleWriter(shots),
    daily: new StyleWriter(daily),
    work: new StyleWriter(work),
    later,
    laterAdded: false,
    video: work.querySelector<HTMLVideoElement>('video'),
    workUp: false,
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

export default defineClockScene(({ sticky, clock, layout }) => {
  const phone = layout === 'phone';
  // 矮屏（P-02b）：手机那一套位置跟着屏高过渡。屏高量固定层，窗口大小变了再量、重画
  let geometry = phone
    ? deckPhoneGeometry(measuredShortness(sticky.clientHeight))
    : DECK_DESKTOP;
  const deck = need(
    sticky.querySelector<HTMLElement>(
      phone ? '[data-phone-deck]' : '[data-deck]',
    ),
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

  // ---- 图片：每位达人平时的内容什么时候到（这一屏自己的时间）。静态帧里就露着的一开始就算到了 ----
  const readyAt = parts.map((part, index): number | undefined =>
    added.includes(cards[index]!) || part.later === part.daily.element
      ? undefined
      : -Infinity,
  );
  parts.forEach((part, index) => {
    if (readyAt[index] !== undefined) return;
    whenImageReady(
      need(part.daily.element.querySelector('img'), '平时的内容那张图'),
      () => {
        readyAt[index] = clock.time;
      },
    );
  });
  const waitingImages = added.map((card) =>
    card.querySelector<HTMLImageElement>('img')!,
  );

  // 静态帧里没露着的那个画面放进卡片：图改成立即加载，视频开始加载（预取）。只放一次
  const addLater = (part: CardParts) => {
    if (part.laterAdded) return;
    part.laterAdded = true;
    for (const image of part.later.querySelectorAll('img')) {
      image.loading = 'eager';
    }
    part.shots.element.append(part.later);
    if (part.video && part.later.contains(part.video)) {
      part.video.preload = 'auto';
      part.video.load();
    }
  };

  // 开始走的时候预取：后四位的卡片放进来，图改成立即加载。在那之前一张都不下载。
  // 静态帧里露着带货作品的那位（@slowpour.sunday），平时的内容也这时放进来
  clock.onStart(() => {
    for (const image of waitingImages) image.loading = 'eager';
    deck.append(...added);
    for (const part of parts) {
      if (part.later === part.daily.element) addLater(part);
    }
  });
  const schedule = createDeckSchedule((creator) => readyAt[creator]);

  // ---- 视频：带货作品露出来时播，收起来时停下、回到开头；钟停了也停 ----
  const play = (video: HTMLVideoElement) => {
    video.play().catch(() => {
      // 浏览器不让播（省电模式等）：留在封面图
    });
  };
  for (const part of parts) {
    const { video } = part;
    if (!video) continue;
    video.muted = true;
    video.addEventListener('playing', () => {
      if (part.workUp) video.dataset.playing = '';
    });
  }
  const showWork = (part: CardParts, up: boolean) => {
    const { video } = part;
    if (!video || up === part.workUp) return;
    part.workUp = up;
    video.currentTime = 0;
    if (up) {
      // 滑上来的那一刻从头播
      if (clock.running) play(video);
    } else {
      // 离开了：停下、回到开头，下一圈滑上来之前看到的是封面图
      video.pause();
      delete video.dataset.playing;
    }
  };
  clock.onRunChange((running) => {
    for (const part of parts) {
      if (!part.video || !part.workUp) continue;
      // 接着播：从停下的地方接着播，不回到开头
      if (running) play(part.video);
      else part.video.pause();
    }
  });

  // ---- 写到页面上 ----
  const draw = (time: number) => {
    deckFrame(schedule, time, geometry).forEach((frame, index) => {
      const part = parts[index]!;
      // 走到位置 2 时预取带货作品（钟开始走之前不预取：开场时 @meili.mornings 已经在位置 2）
      if (
        clock.started &&
        frame.toward !== null &&
        frame.toward >= DECK_PREFETCH_PLACE
      ) {
        addLater(part);
      }
      const style = geometry.cardStyle(frame.pose);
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
      if (frame.tag.stepSize !== undefined) {
        part.row.set('font-size', `${round(frame.tag.stepSize, 2)}px`);
      }
      part.row.set(
        'opacity',
        frame.rowOpacity >= 1 ? '' : String(round(frame.rowOpacity)),
      );
      part.shots.set(
        'transform',
        frame.push === 1 ? '' : `scale(${round(frame.push, 4)})`,
      );
      const offsets = deckShotOffsets(frame.work);
      part.daily.set('transform', deckShotTransform(offsets.daily));
      part.work.set('transform', deckShotTransform(offsets.work));
      showWork(part, frame.work > 0);
      if (part.shown.words !== frame.words) {
        const place = DECK_PLACES[frame.words]!;
        part.step.textContent = place.step;
        part.status.classList.remove('ok', 'wait', 'unknown');
        part.status.classList.add(place.status);
        part.statusText.textContent = place.statusLabel;
        part.shown.words = frame.words;
      }
    });
  };
  clock.onFrame(draw);
  const view = sticky.ownerDocument.defaultView;
  const remeasure = () => {
    geometry = deckPhoneGeometry(measuredShortness(sticky.clientHeight));
    draw(clock.time);
  };
  if (phone) view?.addEventListener('resize', remeasure);

  // ---- 读屏：动效版的说明 ----
  const stillLabel = deck.getAttribute('aria-label');
  deck.setAttribute('aria-label', CREATORS_DECK_LIVE_LABEL);

  // ---- 暂停按钮 ----
  const unmountControls = mountScreenControls(
    sticky,
    clock,
    [],
    undefined,
    layout,
  );

  // 退回静态帧：放进来的四张和放进卡片的另一个画面拿掉，视频停下，静态帧那四张的样式、字放回去
  return () => {
    view?.removeEventListener('resize', remeasure);
    unmountControls();
    restoreAttribute(deck, 'aria-label', stillLabel);
    added.forEach((card) => card.remove());
    parts.forEach((part, index) => {
      if (part.video) {
        part.video.pause();
        delete part.video.dataset.playing;
      }
      if (part.laterAdded) part.later.remove();
      if (added.includes(cards[index]!)) return;
      for (const writer of [
        part.card,
        part.tag,
        part.handle,
        part.row,
        part.shots,
        part.daily,
        part.work,
      ]) {
        writer.restore();
      }
      part.step.textContent = part.still.step;
      part.status.className = part.still.status;
      part.statusText.textContent = part.still.statusText;
    });
  };
});
