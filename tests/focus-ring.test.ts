import baseCss from '../src/styles/base.css?raw';
import { describe, expect, it } from 'vitest';

// 全站的键盘焦点框（src/styles/base.css）跟着文字颜色走。墨色实心、纸色文字的按钮上，框就是纸色，
// 画在按钮外面、落在纸色底上，等于看不见（Issue #49）。这类按钮要在自己的样式里把框换成墨色：
// 外移的那一圈缝露出纸色底，成了「墨色框、纸色缝、墨色按钮」。
// 这里按规则找：凡是背景墨色、文字纸色的样式，同一个文件里都要有对应的 :focus-visible 把框换成墨色。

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

/** 背景墨色、文字纸色，但不是按钮的：不用管焦点框 */
const NOT_BUTTONS = new Map([
  [
    '../src/pages/parts.astro .dark',
    '部件陈列页的深色展台，用来摆深色版的部件，不是按钮',
  ],
]);

const rules = Object.entries(sources).flatMap(([file, source]) =>
  rulesOf(file, source),
);

const inkFilled = rules.filter(
  (rule) =>
    (declares(rule.body, 'background', 'var(--ink)') ||
      declares(rule.body, 'background-color', 'var(--ink)')) &&
    declares(rule.body, 'color', 'var(--paper)') &&
    !NOT_BUTTONS.has(`${rule.file} ${rule.selector}`),
);

describe('墨色实心按钮的焦点框', () => {
  it('找得到现在的四个墨色实心按钮（防止读错文件导致空比空）', () => {
    expect(inkFilled.map((rule) => `${rule.file} ${rule.selector}`)).toEqual(
      expect.arrayContaining([
        '../src/home/EndingScreen.astro .solid',
        '../src/components/form/SubmitButton.astro .submit-button',
        '../src/pages/404.astro .home-link',
        '../src/components/SiteHeader.astro .pill .cta',
      ]),
    );
  });

  it.each(inkFilled.map((rule) => [`${rule.file} ${rule.selector}`, rule]))(
    '%s 聚焦时框是墨色',
    (_name, rule) => {
      const focusRule = rules.find(
        (other) =>
          other.file === rule.file &&
          other.selector
            .split(',')
            .map((part) => part.trim())
            .includes(`${rule.selector}:focus-visible`) &&
          declares(other.body, 'outline-color', 'var(--ink)'),
      );
      expect(
        focusRule,
        `${rule.file} 里缺「${rule.selector}:focus-visible { outline-color: var(--ink); }」`,
      ).toBeDefined();
    },
  );

  it('全站焦点框外移留缝：墨色框和墨色按钮之间要露出底色', () => {
    const global = rulesOf('base.css', baseCss).find(
      (rule) => rule.selector === ':focus-visible',
    );
    expect(global).toBeDefined();
    const offset = /outline-offset\s*:\s*(\d+(?:\.\d+)?)px/.exec(global!.body);
    expect(Number(offset?.[1])).toBeGreaterThanOrEqual(2);
  });
});
