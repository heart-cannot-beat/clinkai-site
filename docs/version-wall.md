# 版本墙

首页的版本墙：一个创意的 40 个示例广告版本铺成一面墙，会自己翻新三轮（W-01，#54；原来的第 2 屏「铺满」和第 3 屏「测试、下一轮」合成了这一屏）。

墙是设计侧手排的：版面、底色、标题、每张用哪张图，都定在交接包的 `design/wall/tiles.json`（第 1 轮）和 `design/wall/rounds.json`（第 2、3 轮）里。站点构建时由 `src/wall/` 直接读这份数据，把里面的图片换成站点图片管线的输出，再输出静态 HTML。线上不跑生成逻辑，不调用任何 AI 接口。

站点不重新排版，也不移植 `design/wall/generate_wall.py`：那是设计侧生成 `tiles.json` 的脚本。

## 文件

| 路径                          | 内容                                                                                                                                               |
| :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/wall/wall.ts`            | `buildWall` 读定稿数据、把每张图交给调用方画、数出三个计数；`renderWallTiles` 输出 HTML                                                            |
| `src/wall/index.ts`           | `versionWall`（第 1 轮）和 `renewingWall`（三轮），构建时读一次。图片走站点的图片管线（`docs/media.md`）                                           |
| `src/wall/renew.ts`           | 会自己翻新的那面墙（W-01）：读三轮的数据、核对、算静态帧，输出静态帧和动效版两份 HTML                                                              |
| `src/wall/RenewingWall.astro` | 首页版本墙那一屏用的组件：静态帧和动效版两份，同一时刻只显示一份。示例素材陈列页（`/media/`）用 `stillOnly` 只摆静态帧                             |
| `src/wall/test-helpers.ts`    | 只给测试用：从设计侧的预览页里取对照用的基准                                                                                                       |
| `src/assets/img/`             | 图片，和站点上别的示例图放在一起，从 `design/assets/img/` 原样拷来。三轮一共用到 70 张（第 1 轮 25 张），全部是虚构品牌 Pebblesound 的 AI 生成示例 |

## 怎么用

```astro
---
import RenewingWall from '../wall/RenewingWall.astro';
import { versionWall } from '../wall';

const { versions, languages, sizes } = versionWall.counts; // 第 1 轮：现在是 40、7、4
---

<!-- 首页版本墙那一屏：静态帧和动效版（见下面「三轮」） -->
<RenewingWall keyVisualStart={keyVisualStart} />
<!-- 只要静态帧 -->
<RenewingWall stillOnly />
```

- **计数不手写。** 进场时计数块里「N 个版本」、动效版无障碍说明里的版本数读 `versionWall.counts`，它是从数据里数出来的：版本数是小图的张数，语言数是 `language` 去重后的个数（没有标题的小图不算），尺寸数是 `ratio` 去重后的个数。`tiles.json` 自带的 `counts` 站点不读，只在测试里拿来核对。
- **坐标是设计稿 1440×900 画布上的像素，墙比画布大。** `left`、`top` 有负数，右边和下边也伸到画布外面，这是设计：由所在的屏用 `overflow: hidden` 裁掉。组件只输出小图和一层 `position: absolute; inset: 0` 的容器；深色底（`#1C1C1B`）、裁切、字体、层级、缩放由所在的屏负责。手机上怎么排要等手机稿。
- **两张特殊的小图。** `keyVisual`（中间最大的母版，进场从它开始）和 `winner`（每轮的赢家）两个字段留在数据里，给版本墙的动效用。
- **图片走站点的图片管线。** 墙里每张图输出成 `<picture>`：AVIF 在前、WebP 兜底、多尺寸、延迟加载，和别处用同一套文件，见 `docs/media.md`。`sizes` 按图在画布上实际显示的宽度写，宽度从设计稿的内联样式里读：铺满小图的场景图按小图的框算，按像素摆放的产品图用样式里写的宽度。`wall.ts` 本身不管图片怎么输出：`buildWall` 收一个把图画成 HTML 的函数，和设计稿对照的测试用 `plainImage` 画成设计稿里的 `<img>`。
- **「示例」必须标。** 墙的无障碍说明（静态帧、动效版各一句，照抄 `design/copy.md`）以「示例：」开头；计数块里那行文案末尾的「· 示例」由所在的屏照 `design/copy.md` 写上。

## 三轮：会自己翻新的那面墙（W-01）

首页的版本墙（`src/home/WallRenewScreen.astro`）会自己翻新：一张胜出以后，其余 39 张翻面，变成从它长出来的新版本，一共三轮，第 3 轮之后翻回第 1 轮。数据和规则见 `design/wall/README.md`「三轮」，动法见 `docs/scenes.md`「按时间自己播的一屏」。

- **数据。** 第 1 轮还是 `design/wall/tiles.json`；第 2、3 轮读 `design/wall/rounds.json`：同样的 40 格，字段和 `tiles.json` 一样，多一个 `carriedOver`（上一轮的赢家，留在原位、内容不变）。每轮的赢家、它抬起来的位置、「胜出」放哪、各段多少毫秒，都在 `rounds.json` 里，代码里不另写一份。三个计数（40、7、4）只从第 1 轮数。
- **构建时核对。** `src/wall/renew.ts` 读数据时核对：三轮都是 40 格、位置大小比例一一对应；每轮正好一张赢家，和 `winner` 对象说的是同一格；留下来的那一张是上一轮的赢家、内容没变。对不上构建就报错。
- **每一格三面。** 动效版的墙每格一个外框（只有位置），里面三面（三轮各一面，写法和小样 `motion/wall-renew-prototype/` 的 `.f` 一样），同一时刻只显示一面；第 2、3 轮的两面先藏着（`hidden`），里面的图延迟加载，不会去下载。另有一层翻的时候压暗用的薄片。
- **静态帧从数据算。** 退路显示的那一帧（`design/screens/02-wall-renew.html`）由 `renderStillFrame` 按 `rounds.json` 的 `stillFrame` 算出来：小图中心离第 1 轮赢家中心 690 以内的已经是第 2 轮，690 到 860 停在翻的中途（转多少度、多暗照小样的 `still()`），更远的还是第 1 轮、整组暗着；赢家抬着。和设计稿逐字一致（图片元素除外），测试会比。
- **两份同时在页面上。** 静态帧和动效版都写在 HTML 里，动效模式下只显示动效版，其余情况只显示静态帧；藏起来的那一份（`display: none`）里的图不下载。
- **图片。** 三轮一共 70 张图，都走站点的图片管线。动效版里第 2、3 轮的图不进首屏的请求：钟开始走（这一屏六成进了视口）时才改成立即加载；场景模块等每一面的图下载、解码完，记下到齐的时刻，轮到哪一格翻、它的图还没到，这一格先不翻，到了再翻。
- **七张按像素摆的照片。** `rounds.json` 里有七张带人的图，`<img>` 写的是像素位置和宽高（和产品图一样的写法），不是铺满：原图桌上多出一个装着耳机的盒子，要裁在小图外面。不要改成铺满（`design/wall/README.md`「三轮」、`design/assets/manifest.json` 里这七张的 `note`）。图片管线按样式里写的宽度出图，和产品图一样。
- **同一轮里同一张照片不出现两次。** 测试会查（产品图配纯色底的那些不算照片）。

## 规则

- 墙里只有广告图片和产品图，**没有达人素材**。`design/assets/manifest.json` 里 `kind` 是 `creator-…` 的图和视频不能进墙，测试会拦住。
- 小图里的图片只能是设计稿的那一种写法（`<img src alt style>`），地址只能指向交接包的 `assets/img/`。认不出的写法、别的地址、从样式里看不出显示多大，构建都会报错，不会原样输出。
- 只用图片清单里虚构品牌的示例素材，不放真实客户的东西。
- 不改文案和设计。标题、底色、位置都以交接包为准。

## 设计侧重新导出之后

`design/wall/tiles.json` 变了，站点下一次构建就跟着变，一般不用改代码。要做的是：

1. 图片换了或加了：按 `docs/media.md` 的「设计侧重新导出之后」同步 `src/assets/img/`。缺哪张、多哪张、哪张内容对不上，`npm run test` 会指出来。
2. `design/wall/rounds.json` 变了也一样，站点下一次构建就跟着变；格子、赢家、留下来的那一张对不上时构建报错，按报错的说明在 Issue 里报给设计侧。
3. 跑 `npm run test`。它对照的是：三轮按设计稿的写法画出来，和 `design/wall/preview.html`、`preview-round2.html`、`preview-round3.html` 一字不差；静态帧和 `design/screens/02-wall-renew.html` 一字不差（站点上的图换成了 `<picture>`，首页的测试对照时只忽略图片元素自己的属性）；动效版每格三面和小样一样；同一轮里照片不重复；墙里没有达人素材（`src/wall/wall.test.ts`、`renew.test.ts`、`tests/home-page.test.ts`）。
4. 版本墙那一屏的文字（无障碍说明、计数块、暂停按钮的名称）变了：改 `src/data/wall.ts`，照抄 `design/copy.md`。
5. `tiles.json`、`rounds.json` 的字段变了：改 `src/wall/wall.ts` 里的 `DesignTile`、`src/wall/renew.ts` 里的 `DesignRounds`。

代码和交接包对不上、又不是同步的问题时，在 Issue 里报，不要改 `design/`，也不要在代码里绕过去。
