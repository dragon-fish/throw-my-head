# throw-my-head

[English](README.md)

一个 QQ 软软的 [bot-avatar](https://github.com/Jaciezyt/bot-avatar) 看板娘，任何网页都能放：她待在角落里，可以拖、可以甩、可以摇、可以戳。

[![拖动、甩出、戳、摇晃、收起她](docs/demo.webp)](https://pages.epb.wiki/throw-my-head/)

**演示：https://pages.epb.wiki/throw-my-head/**

原本是给 [将来过去时](https://www.epb.wiki/about) 做的看板娘，在那里的每个页面上都能看到她。

- **拖**：她像挂在弹簧上一样跟着指针，脸会随速度像果冻一样晃。
- **甩**：拖动中松手，她会继续滑出去，撞到屏幕边缘弹回来，还会被挤扁一下。
- **摇**：使劲来回摇，她会生气。
- **戳**：点一下她会开心，一直戳就会生气。
- **发疯**：3 秒内连戳 10 下，她会疯掉，满屏乱跑，一边跑一边微微拐弯，撞墙就弹回来，几秒后跑累了自己停下（也可以直接抓住她）。
- **收起**：可以收起成角色配色的小按钮，按钮上的眼睛会跟着指针、会眨眼，点一下变回来。
- 会记住你把她放在哪里、是不是收起了。传入多个角色时，每次打开页面随机选一个，所有角色都出现过之前不会重复。

只有一个文件，纯 JavaScript（ES module），没有依赖，不需要构建。

## 用法

先加载 [@bot-avatar/core](https://www.npmjs.com/package/@bot-avatar/core)（它定义了 `<bot-avatar>`），再加载 `throw-my-head.js`：

```html
<script type="module">
  import 'https://cdn.jsdelivr.net/npm/@bot-avatar/core@0.1.1/src/bot-avatar.js'
  import { createMascot } from './throw-my-head.js'

  createMascot({
    characters: [{ id: 'mine', pack: '/avatars/mine.json', color: '#ea86dc' }],
  })
</script>
```

把 `throw-my-head.js` 复制到你的项目里，或者从 jsDelivr 引用：`https://cdn.jsdelivr.net/gh/dragon-fish/throw-my-head/throw-my-head.js`。用打包工具的话可以直接从 GitHub 安装（没有发到 npm），比如 `pnpm add github:dragon-fish/throw-my-head#v0.1.1`，然后 `import { createMascot } from 'throw-my-head'`，自带类型声明。

你需要给自己的角色准备一个头像包（`.json`）：用 [bot-avatar 制作页](https://bot-avatar.jaciezyt.com/#/maker) 做一个，然后自己托管。

## API

### `createMascot(options)`

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `characters` | 必填 | 可选的角色，至少一个（见下文）。 |
| `container` | `document.body` | 看板娘的元素放在哪里。 |
| `storageKey` | `'throw-my-head'` | `localStorage` / `sessionStorage` 键名的前缀。 |
| `hidden` | `false` | 一开始是否隐藏（见 `setHidden`）。头像和头像包要等她第一次以展开状态显示时才加载。 |
| `labels` | 英文 | `{ poke, collapse, expand }`：提示文字和无障碍标签。 |

返回一个对象：

| | |
| --- | --- |
| `element` | 看板娘的根元素。 |
| `character` | 这次选中的角色。 |
| `moveTo(x, y)` | 用弹簧把她拉到 `(x, y)`（她的左上角，视口坐标 px，会限制在屏幕内），路上会像被拖动时一样晃。 |
| `setCollapsed(collapsed)` | 收起成小按钮（`true`）或展开（`false`），带变形过渡。返回 Promise。 |
| `setHidden(hidden)` | 淡出隐藏（隐藏后不再接收点击）或淡入显示。 |
| `crazy(duration)` | 让她发疯 `duration` 毫秒（默认 6000）。 |
| `calmDown()` | 提前结束发疯，她会滑行着停下。 |
| `destroy()` | 移除看板娘和所有监听器。 |

### 角色

| 字段 | | 说明 |
| --- | --- | --- |
| `id` | 必填 | 记在 `sessionStorage` 里，用来避免重复。 |
| `pack` | 必填 | 头像包的 URL。 |
| `color` | 必填 | 收起按钮的身体颜色。 |
| `mini` | 可选 | 加在收起按钮上的 SVG：耳朵、角、呆毛…… |
| `miniScale` | 可选 | 整个收起按钮（连同身体）的缩放，默认 `1`。 |

收起按钮画在 `0 0 50 42` 的 viewBox 上，身体是从 (1, 2) 到 (49, 41) 的圆润麻薯形，眼睛大约在 y = 11–22。在 `mini` 里：

- `class="tone"` 用 `color` 填充和描边；
- `class="inner"` 是浅色高光（35% 的白色）；
- 带 `data-layer="back"` 的元素画在身体后面，其余画在身体前面。

```js
{
  id: 'omain',
  pack: 'https://example.com/omain.json',
  color: '#ea86dc',
  mini: `
    <path data-layer="back" class="tone" d="M3.9-.3L16 5.4L18 12L4.6 13.1C3.1 10 1.5 5.3 2.1.7Q2.4-1 3.9-.3Z"/>
    <path data-layer="back" class="tone" transform="matrix(-1 0 0 1 50 0)" d="M3.9-.3L16 5.4L18 12L4.6 13.1C3.1 10 1.5 5.3 2.1.7Q2.4-1 3.9-.3Z"/>
    <path data-layer="back" class="inner" d="M4 1.5L11.3 4.8C9.2 6 7.1 8.2 5.9 10.7C4.6 8 3.9 4.6 4 1.5Z"/>
    <path data-layer="back" class="inner" transform="matrix(-1 0 0 1 50 0)" d="M4 1.5L11.3 4.8C9.2 6 7.1 8.2 5.9 10.7C4.6 8 3.9 4.6 4 1.5Z"/>
    <path data-layer="back" class="tone" style="fill:none;stroke-width:3;stroke-linecap:round" d="M24.5 3.5C22-2.5 27-6.5 30.5-4.4C33.2-2.8 31-0.2 29.2-1.6"/>`,
}
```

`mini` 是在 50px 左右的大小下看的，辨认它靠的只有轮廓：

- 耳朵和配饰画小一点，比角色身上的比例更小：超出身体的部分会让她看起来比别的角色大一圈。非超出不可时，用 `miniScale` 把整个按钮缩小。
- 先把轮廓的方向画对，再考虑大小：耳朵往哪边倾、哪条边是直的哪条带弧度、耳尖是尖是钝。对照角色的立绘确认，别只看头像。
- 这个大小下留不住的东西直接去掉：蝴蝶结、发珠、文字。

### 样式

样式通过 `document.adoptedStyleSheets` 添加（所以 swup 这类会改写 `<head>` 的路由删不掉它），排在页面自己的样式之后。要调整看板娘，在 `:root` 或任意祖先元素上设置这些 CSS 变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `--tmh-size` | `100px` | 头像尺寸。 |
| `--tmh-size-small` | `72px` | 屏幕宽度不超过 640px 时的头像尺寸。 |
| `--tmh-z` | `35` | `z-index`。 |
| `--tmh-button-bg` | 85% 的白色 | 圆形收起按钮的背景。 |
| `--tmh-button-color` | `#555` | 它的图标颜色。 |

开启了 `prefers-reduced-motion` 时，她会直接跟着指针走，没有滑行、晃动、变形动画，也不会发疯。

## 开发

```sh
bun test
bun run types   # 改了 JSDoc 之后重新生成 throw-my-head.d.ts
```

测试覆盖纯函数部分（物理、位置、选角色）。本地试演示页需要通过 http 打开这个文件夹，比如 `python3 -m http.server`。`record.html` 是录上面那种演示片段用的空白舞台：她一开始就在窗口正中，按 <kbd>R</kbd> 让她弹回正中，录的片段可以首尾同帧。

## 授权

- 代码：[MIT](LICENSE)。
- 演示用的角色沃利杰诺·梅因（Original Main）及她的头像包（`https://r2.epb.wiki/bot-avatars/omain.json`）：© [dragon-fish](https://www.epb.wiki/about)，[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)。在你自己的网站上请使用你自己的角色。
