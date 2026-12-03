import { describe, expect, it } from 'vitest';
import creatorsFrame from '../../design/screens-mobile/page-products-creators-664.html?raw';
import adsFrame from '../../design/screens-mobile/page-products-ads-664.html?raw';
import {
  RING_PHONE_VISIBLE,
  ringPhoneDragStep,
  ringPhonePose,
  ringPhoneStackStyle,
} from './ads-ring';
import {
  DECK_PHONE,
  DECK_PHONE_ENTER,
  DECK_PHONE_EXIT,
  deckPhoneGeometry,
} from './creators-deck';

// 产品页第 2、3 屏的矮屏（P-02b，design/motion.md「手机版 · 矮屏」）：屏高 664 时（u = 1）的数
// 和 design/screens-mobile/*-664.html 那一帧一样，664 到 844 之间按比例过渡，844 那一帧（u = 0）不变。
// 位置靠截图对比（tests/visual/phone.spec.ts 的「手机 664」），这里核对数。

describe('产品页第 2 屏那一圈（page-products-ads-664.html）', () => {
  it('看得见的三叠：0.6 倍、中心 (195, 340)，和那一帧的变换一字不差', () => {
    for (const place of RING_PHONE_VISIBLE) {
      const { transform } = ringPhoneStackStyle(ringPhonePose(place, 1), 1);
      expect(adsFrame).toContain(`transform: ${transform}`);
    }
  });

  it('844 那一帧不变：u = 0 和不给 u 一样', () => {
    for (let place = 0; place < 7; place += 1) {
      expect(ringPhoneStackStyle(ringPhonePose(place, 0), 0)).toEqual(
        ringPhoneStackStyle(ringPhonePose(place)),
      );
    }
  });

  it('手滑 215px 转一格 [664：179]，中间按比例', () => {
    expect(ringPhoneDragStep(0)).toBe(215);
    expect(ringPhoneDragStep(1)).toBe(179);
    expect(ringPhoneDragStep(0.5)).toBe(197);
  });
});

describe('产品页第 3 屏的卡片（page-products-creators-664.html）', () => {
  const short = deckPhoneGeometry(1);

  it('四个位置的宽、高、位置、转角和那一帧一字不差', () => {
    short.places.forEach((place) => {
      const style = short.cardStyle(place);
      expect(creatorsFrame).toContain(
        `width: ${style.width}; height: ${Number.parseFloat(style.height).toFixed(1)}px;`,
      );
      expect(creatorsFrame).toContain(
        `transform: translate(${place.x}px,${place.y}px) rotate(${place.turn}deg)`,
      );
    });
  });

  it('账号名和那一行：离左离顶 7、7、9、12（位置 3 离卡片底 64，取整到 263），字号照那一帧', () => {
    const boxes = [0, 1, 2, 3].map((place) => short.tagBox(place));
    expect(boxes.map((box) => [box.left, box.top])).toEqual([
      [7, 7],
      [7, 7],
      [9, 9],
      [12, 263],
    ]);
    expect(boxes.map((box) => [box.fontSize, box.stepSize])).toEqual([
      [11, 10],
      [12, 11],
      [13, 11],
      [16, 11],
    ]);
    for (const box of boxes) {
      expect(creatorsFrame).toContain(
        `left: ${box.left}px; right: 6px; top: ${box.top}px`,
      );
    }
  });

  it('进场、离开：664 那一帧是 (−110, 90) 宽 64、(420, 60) 宽 180，转角、去色、亮度不变', () => {
    expect(short.enter).toEqual({
      ...DECK_PHONE_ENTER,
      x: -110,
      y: 90,
      w: 64,
    });
    expect(short.exit).toEqual({ ...DECK_PHONE_EXIT, x: 420, y: 60, w: 180 });
  });

  it('844 那一帧不变；中间按比例', () => {
    expect(deckPhoneGeometry(0).places).toEqual(DECK_PHONE.places);
    expect(deckPhoneGeometry(0).tagBox(3)).toEqual(DECK_PHONE.tagBox(3));
    const middle = deckPhoneGeometry(0.5);
    expect(middle.places[3]).toMatchObject({ x: 195, y: 69, w: 195 });
    expect(middle.tagBox(1).left).toBe(7.5);
  });
});
