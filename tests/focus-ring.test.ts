import baseCss from '../src/styles/base.css?raw';
import { describe, expect, it } from 'vitest';

// 全站的键盘焦点框（src/styles/base.css）跟着文字颜色走。实心按钮配白字（--paper）时，框就是白的，
// 画在按钮外面、落在白底上，等于看不见（Issue #49）。这类按钮要在自己的样式里把框换成按钮的底色：
// 外移的那一圈缝露出白底，成了「墨色框、白缝、墨色按钮」或「蓝框、白缝、蓝按钮」。
// 12-04（A+，#105）起实心按钮有两种底色：墨色（版本墙页头、404），电光蓝（三个「最后一步」的按钮，
// 和首屏页头的「预约沟通」，W-07，#112）。
// 这里按规则找：凡是背景墨色或电光蓝、文字白色的样式，同一个文件里都要有对应的 :focus-visible，
// 把框换成和背景一样的颜色。

const sources = import.meta.glob<string>('../src/**/*.{astro,css}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

interface Rule {
  file: string;
  selector: string;
  body: string;
}

/** 一个文件里所有的样式规则（.astro 取 <style> 里的，去掉注释；@media 里的规则也算） */
function rulesOf(file: string, source: string): Rule[] {
  const blocks = file.endsWith('.css')
    ? [source]
    : [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(
        (m) => m[1]!,
      );
  return blocks.flatMap((block) =>
    [
      ...block
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .matchAll(/([^{}]+)\{([^{}]*)\}/g),
    ].map((m) => ({
      file,
      selector: m[1]!.trim().replace(/\s+/g, ' '),
      body: m[2]!,
    })),
  );
}

/** 规则里有没有「属性: 值」这一条（color 不会误配到 background-color） */
function declares(body: string, property: string, value: string): boolean {
  const escaped = value.replace(/[()]/g, '\\$&');
  return new RegExp(
    `(?:^|;)\\s*${property}\\s*:\\s*${escaped}\\s*(?:;|$)`,
  ).test(body);
}

/** 实心按钮能用的底色：框要换成同一个颜色 */
const FILLS = ['var(--ink)', 'var(--accent)'] as const;

/** 背景墨色、文字白色，但不是按钮的：不用管焦点框 */
const NOT_BUTTONS = new Map([
  [
    '../src/pages/parts.astro .dark',
    '部件陈列页的深色展台，用来摆深色版的部件，不是按钮',
  ],
]);

const rules = Object.entries(sources).flatMap(([file, source]) =>
  rulesOf(file, source),
);

/** 这条规则的实心底色（墨色或电光蓝）；不是实心白字的返回 undefined */
function fillOf(rule: Rule): (typeof FILLS)[number] | undefined {
  if (!declares(rule.body, 'color', 'var(--paper)')) return undefined;
  if (NOT_BUTTONS.has(`${rule.file} ${rule.selector}`)) return undefined;
  return FILLS.find(
    (fill) =>
      declares(rule.body, 'background', fill) ||
      declares(rule.body, 'background-color', fill),
  );
}

const filled = rules.flatMap((rule) => {
  const fill = fillOf(rule);
  return fill ? [{ rule, fill }] : [];
});

describe('实心白字按钮的焦点框', () => {
  it('找得到现在的实心按钮（防止读错文件导致空比空）', () => {
    expect(
      filled.map(({ rule, fill }) => `${rule.file} ${rule.selector} ${fill}`),
    ).toEqual(
      expect.arrayContaining([
        // 三个「最后一步」的按钮：电光蓝（结尾在桌面、手机各一个）
        '../src/home/EndingScreen.astro .solid var(--accent)',
        '../src/home/EndingScreen.astro .p-solid var(--accent)',
        '../src/phone/PhoneCorners.astro .menu-cta var(--accent)',
        '../src/components/form/SubmitButton.astro .submit-button var(--accent)',
        // 首屏页头的「预约沟通」（W-07，#112）
        '../src/components/SiteHeader.astro .plain .cta.accent var(--accent)',
        // 墨色的
        '../src/pages/404.astro .home-link var(--ink)',
        '../src/components/SiteHeader.astro .pill .cta var(--ink)',
      ]),
    );
  });

  it.each(
    filled.map(({ rule, fill }) => [
      `${rule.file} ${rule.selector}`,
      rule,
      fill,
    ]),
  )('%s 聚焦时框和按钮同色', (_name, rule, fill) => {
    const focusRule = rules.find(
      (other) =>
        other.file === rule.file &&
        other.selector
          .split(',')
          .map((part) => part.trim())
          .includes(`${rule.selector}:focus-visible`) &&
        declares(other.body, 'outline-color', fill),
    );
    expect(
      focusRule,
      `${rule.file} 里缺「${rule.selector}:focus-visible { outline-color: ${fill}; }」`,
    ).toBeDefined();
  });

  it('全站焦点框外移留缝：实心按钮和同色的框之间要露出底色', () => {
    const global = rulesOf('base.css', baseCss).find(
      (rule) => rule.selector === ':focus-visible',
    );
    expect(global).toBeDefined();
    const offset = /outline-offset\s*:\s*(\d+(?:\.\d+)?)px/.exec(global!.body);
    expect(Number(offset?.[1])).toBeGreaterThanOrEqual(2);
  });
});
