# throw-my-head：可以甩来甩去的 bot-avatar 看板娘

## Goal

把 www.epb.wiki 的看板娘（基于 `@bot-avatar/core`）抽成一个不依赖任何框架的开源小库，让别人可以直接复制或引用，在自己的网页角落放一个 QQ 软软、能拖、能甩、能捏的头。演示页挂在 GitHub Pages 上。

## Scope

- In：看板娘本体（展开的头像 + 收起的 mini 按钮）、全部交互手感、发疯彩蛋、多角色配置、演示页、录制页、中英双语 README、物理函数单测；epb-universe 的看板娘改用本库。
- Out：
  - 发布到 npm。
  - 框架封装（Vue / React / Astro 组件）。
  - 按页面区域自动隐藏的逻辑本身（库只提供 `setHidden`，什么时候藏由使用者决定）。

## Decisions

1. 仓库为 `dragon-fish/throw-my-head`，演示地址是 https://pages.epb.wiki/throw-my-head/ 。GitHub Pages 直接从 `main` 分支根目录发布，不需要构建。
   Why：`pages.epb.wiki` 已经绑定在 `dragon-fish.github.io` 上，项目页自动挂在 `/<仓库名>/` 下。

2. 源码是纯 JS（ES module），用 JSDoc 标类型，不需要构建，全部代码在一个文件 `throw-my-head.js` 里。
   Why：可以直接复制一个文件拿去用；演示页可以直接 import 源码。

3. 不打包 `@bot-avatar/core`，由使用者自己引入。演示页从 jsDelivr 引入固定版本：`import 'https://cdn.jsdelivr.net/npm/@bot-avatar/core@0.1.1/src/bot-avatar.js'`。
   Why：core 是一个自注册 `<bot-avatar>` 的脚本，不需要也不应该由本库重复打包；使用者可以自己选择 CDN 或者 npm。

4. API：
   ```js
   import { createMascot } from './throw-my-head.js'
   const mascot = createMascot({
     characters: [{ id, pack, color, mini }], // 必填，至少一个
     container,   // 可选，默认 document.body
     storageKey,  // 可选，localStorage / sessionStorage 键名前缀，默认 'throw-my-head'
     hidden,      // 可选，初始是否隐藏，默认 false；隐藏期间不创建头像、不加载头像包
     labels,      // 可选，{ poke, collapse, expand }：提示和无障碍文案，默认英文
   })
   mascot.moveTo(x, y)        // 用拖拽的弹簧把她拉到 (x, y)（左上角，视口 px，限制在屏幕内）
   await mascot.setCollapsed(true | false) // 代码收起 / 展开，带变形过渡
   mascot.setHidden(true | false)          // 淡出隐藏 / 淡入显示，隐藏时不接收点击
   mascot.crazy(duration)     // 发疯，默认 6000ms
   mascot.calmDown()          // 提前结束发疯
   mascot.destroy()
   ```
   - `pack`：头像包 URL。
   - `color`：mini 按钮的身体色。
   - `mini`：可选，SVG 片段，画在 50×42 的 viewBox 上，用来加兽耳、角之类的差分；不传就是通用麻薯形。片段里的 `class="tone"` 会使用 `color`，`data-layer="back"` 的元素画在身体后面，其余画在身体前面。
   Why：用户要求演示能传入多个角色配置以及 mini 形象。

4a. 发疯彩蛋：她以固定速度（约 1.4px/ms）在视口里横冲直撞，前进方向带随机漂移（转向速度做随机游走并限幅），走弧线而不是直线；撞墙按镜面反射弹开、不减速，照样挤扁；全程果冻形变；展开时开头播一次 `angry`，收起时眼睛保持 `\ /`。到时间后交给普通滑行，靠摩擦减速停下；中途按住她立即结束，转为拖拽。3 秒内连戳 10 下会触发。`prefers-reduced-motion` 时不发疯。
   Why：用户要求「疯了一样弹来弹去，行进中微微偏转角度」；连戳 4 下已经会生气，再戳就被逼疯，顺理成章；自己停下不吵。

4b. 按钮配色可用 CSS 变量 `--tmh-button-bg`、`--tmh-button-color` 覆盖（展开时右上角那个用来收起的圆形小按钮）。
   Why：epb-universe 有深色主题，固定的白底按钮在深色下太刺眼。

5. 每次完整加载页面时，从 `characters` 里按保底规则随机选一个角色：sessionStorage 记录本会话已经出现过的角色，全部出现过一轮之前不会重复，新一轮的第一个不会和上一轮最后一个相同。
   Why：纯随机太看脸。

6. 交互手感沿用本站已上线的版本，参数不变：
   - 拖动超过 5px 算拖拽，否则算戳。戳一下播放 `happy`，2 秒内戳 4 下播放 `angry`。
   - 拖拽时弹簧跟随（欠阻尼），脸随速度做果冻形变。
   - 松手速度 ≥ 0.35px/ms 时甩出：惯性滑行，碰到视口边缘带损耗反弹。
   - 撞到视口边缘时被挤扁一下：贴墙那条边不动，撞得越快越扁（8%–30%），然后回弹。
   - 来回摇晃会生气：展开时播放 `angry`；收起时眼睛变成 `\ /` 并抖一下。冷却 1.5 秒。
   - 松手检测挂在 window 的捕获阶段，并对按钮全部松开的移动事件、失去指针捕获、窗口失焦兜底，保证头不会粘在鼠标上。
   - `prefers-reduced-motion` 时直接跟手，没有滑行和形变。
   Why：这些参数都是在本站实测调过、用户确认过的。

7. 可以收起成 mini 按钮，使用透明度加模糊的交叉淡化变形过渡，约 0.56 秒。mini 按钮的眼睛跟随指针，腮红跟着移动一半距离，会随机眨眼；触屏设备上眨眼时顺便随机看向别处。展开时头像使用 `track="page"`。

8. 位置和收起状态存在 localStorage，位置按离最近的两条边来记，窗口尺寸变化时限制在视口内。默认在左下角。尺寸和层级通过 CSS 变量调整：`--tmh-size`（默认 100px）、`--tmh-size-small`（`max-width: 640px` 时，默认 72px）、`--tmh-z`（默认 35）；样式规则只读这些变量、不在根元素上设置它们，页面在 `:root` 上设置即可生效。
   Why：adoptedStyleSheets 排在页面样式之后，同优先级时我们的规则会赢，页面直接写选择器覆盖不了。

9. 样式通过 `document.adoptedStyleSheets` 注入，不往 `<head>` 插 `<style>`。根元素是普通的 light DOM。
   Why：swup 这类会同步 `<head>` 的路由会删掉插进去的 `<style>`。而且在 bot-avatar PR #4（基础样式移进 shadow root）发布之前，`<bot-avatar>` 的基础样式在文档级别，放进我们自己的 shadow root 里会失效。

10. 授权：代码使用 MIT。演示角色 omain 的头像包从 `https://r2.epb.wiki/bot-avatars/omain.json` 加载，角色形象按 CC BY-NC-SA 4.0 授权。README 开头和演示页加载头像包的那一行注释里都要写明，并提醒使用者换成自己的头像包或者自行托管。
    Why：用户希望代码可以随便用，但角色是用户原创的，不能商用。

11. 演示页是单文件 `index.html`，只放 omain，mini 沿用本站的耳朵，页面上简短说明能做哪些操作，中英文都写。

12. 单测只覆盖物理和选角这些纯函数：释放速度、滑行和反弹、撞墙挤扁、摇晃检测、弹簧、果冻形变、位置锚点、保底随机、发疯步进。用 `bun test` 跑，不引入测试依赖。物理函数作为具名导出暴露出来供测试使用，在 README 里不作为公开 API 介绍。

13. 仓库带一个不发布的 `package.json`（`name: throw-my-head`，`exports` 指向 `throw-my-head.js`），供 pnpm 以 GitHub 依赖引入；用 git tag 标版本（从 `v0.1.0` 开始）。
    Why：epb-universe 用 `pnpm add github:dragon-fish/throw-my-head#<tag>` 引入，版本锁在 lockfile，打包进站点。

14. epb-universe 改用本库：`Mascot.astro` 只保留站点专属的部分——四个角色（含 mini 差分，颜色写成 SVG 属性）、中文 `labels`、首页大厅可见时 `setHidden(true)`、深色主题下的按钮配色；物理、位置、选角的副本全部删除。core 改为页面加载时引入，头像包仍在首次展开显示时加载；存储键改为库的格式，线上用户记住的位置和收起状态会丢一次。
    Why：两套实现分别维护太麻烦；用户接受 core 提前加载和位置丢一次。

## Acceptance

- 在 https://pages.epb.wiki/throw-my-head/ 能看到 omain，可以拖动（弹簧跟随和果冻形变）、甩出撞墙挤扁、摇晃生气、戳一下开心、收起和展开；刷新后位置和收起状态都保持不变。
- 在视口外松手、松手事件丢失、窗口失焦时，头都不会粘在鼠标上。
- 传入两个角色时，连续刷新会按保底规则轮换。
- 只复制 `throw-my-head.js` 和 core 的 CDN 引入两行代码，就能在一个空白页面上跑起来。
- `bun test` 全部通过。
- README 中英文两份，都写明代码 MIT、omain 为 CC BY-NC-SA 4.0。
- 连戳 10 下她会发疯：弧线乱跑、撞墙反弹挤扁，几秒后减速停下；中途按住她立即停。
- epb-universe 改用本库后，原有交互全部保持，首页大厅可见时隐藏，中文提示，深浅主题下按钮都协调。
