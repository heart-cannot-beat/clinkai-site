import { describe, expect, it } from 'vitest';
import { between, heroFit, shortCss, shortness } from './short';

describe('矮屏的过渡（P-02b，motion.md「手机版 · 矮屏」）', () => {
  it('844 及以上是 0，664 及以下是 1，中间按比例（motion.md 的 t 是 1 − u）', () => {
    expect(shortness(932)).toBe(0);
    expect(shortness(844)).toBe(0);
    expect(shortness(754)).toBe(0.5);
    expect(shortness(664)).toBe(1);
    expect(shortness(560)).toBe(1);
    expect(1 - shortness(700)).toBeCloseTo((700 - 664) / 180, 10);
  });

  it('两帧之间取数：u = 0 时正好是 844 那一帧的数', () => {
    expect(between(146, 78.7, 0)).toBe(146);
    expect(between(146, 78.7, 1)).toBeCloseTo(78.7, 10);
    expect(between(146, 78.7, 0.5)).toBeCloseTo(112.35, 10);
  });

  it('首屏比 664 矮时那一块缩小 (H − 142) ÷ 522，664 及以上不缩', () => {
    expect(heroFit(844)).toBe(1);
    expect(heroFit(664)).toBe(1);
    expect(heroFit(560)).toBeCloseTo(418 / 522, 10);
    expect(heroFit(100)).toBe(0);
  });

  it('写进样式：两帧一样时直接写数，不一样时从 844 那一帧的数往 664 的数走', () => {
    expect(shortCss(7, 7)).toBe('7px');
    expect(shortCss(-60, -110)).toBe('calc(-60px + -50px * var(--short-u))');
    expect(shortCss(0.723, 0.6, '')).toBe(
      'calc(0.723 + -0.123 * var(--short-u))',
    );
  });
});
