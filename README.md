# throw-my-head

[简体中文](README.zh-CN.md)

A squishy [bot-avatar](https://github.com/Jaciezyt/bot-avatar) mascot for any web page: she sits in a corner, and you can drag her, fling her, shake her and poke her.

[![Dragging, flinging, poking, shaking and collapsing her](docs/demo.webp)](https://pages.epb.wiki/throw-my-head/)

**Demo: https://pages.epb.wiki/throw-my-head/**

Made for the mascot of [将来过去时 (EPB Universe)](https://www.epb.wiki/about), where she lives on every page.

- **Drag**: she trails the pointer on a spring, and her face wobbles like jelly with the speed.
- **Fling**: let go while moving and she glides on, bounces off the edges of the screen, and gets squashed against them for a moment.
- **Shake**: shake her hard and she gets angry.
- **Poke**: a click makes her happy; keep poking and she gets angry.
- **Go crazy**: poke her ten times in a row and she loses it, racing around the screen in wobbly curves and bouncing off the walls, until she runs out of steam (or you catch her).
- **Collapse**: she folds into a small button in her own color, whose eyes follow the pointer and blink. It morphs back when clicked.
- She remembers where you left her and whether she was collapsed. With several characters, one is picked on each page load, with no repeats until all of them have shown up.

One file, plain JavaScript (ES module), no dependencies and no build step.

## Usage

Load [@bot-avatar/core](https://www.npmjs.com/package/@bot-avatar/core) (it defines `<bot-avatar>`) and `throw-my-head.js`:

```html
<script type="module">
  import 'https://cdn.jsdelivr.net/npm/@bot-avatar/core@0.1.1/src/bot-avatar.js'
  import { createMascot } from './throw-my-head.js'

  createMascot({
    characters: [{ id: 'mine', pack: '/avatars/mine.json', color: '#ea86dc' }],
  })
</script>
```

Copy `throw-my-head.js` into your project, or import it from jsDelivr: `https://cdn.jsdelivr.net/gh/dragon-fish/throw-my-head/throw-my-head.js`. With a bundler, install it from GitHub (it is not on npm), e.g. `pnpm add github:dragon-fish/throw-my-head#v0.1.1`, and `import { createMascot } from 'throw-my-head'`; types come with it.

You need an avatar pack (`.json`) for your character: make one with the [bot-avatar maker](https://bot-avatar.jaciezyt.com/#/maker), and host it yourself.

## API

### `createMascot(options)`

| Option | | |
| --- | --- | --- |
| `characters` | required | The characters to pick from, at least one (see below). |
| `container` | `document.body` | Where the mascot's element goes. |
| `storageKey` | `'throw-my-head'` | Prefix of the `localStorage` / `sessionStorage` keys. |
| `hidden` | `false` | Start hidden (see `setHidden`). The avatar and its pack load only once she is first shown expanded. |
| `labels` | English | `{ poke, collapse, expand }`: the tooltip and accessible labels. |

Returns an object with:

| | |
| --- | --- |
| `element` | The mascot's root element. |
| `character` | The character that was picked. |
| `moveTo(x, y)` | Spring her over to `(x, y)`, her top-left corner in viewport px (kept on screen), wobbling on the way like when dragged. |
| `setCollapsed(collapsed)` | Collapse her to the button (`true`) or expand her (`false`), with the morph. Returns a promise. |
| `setHidden(hidden)` | Fade her out (she stops catching the pointer) or back in. |
| `crazy(duration)` | Drive her crazy for `duration` ms (default 6000). |
| `calmDown()` | End a crazy run early; she glides to a stop. |
| `destroy()` | Remove the mascot and its listeners. |

### Characters

| Field | | |
| --- | --- | --- |
| `id` | required | Remembered (in `sessionStorage`) to avoid repeats. |
| `pack` | required | URL of the avatar pack. |
| `color` | required | The collapsed button's body color. |
| `mini` | optional | SVG markup added to the collapsed button: ears, horns, a curl… |

The collapsed button is drawn on a `0 0 50 42` viewBox; its body is a rounded mochi from (1, 2) to (49, 41), with the eyes around y = 11–22. In `mini`:

- `class="tone"` fills and strokes with `color`;
- `class="inner"` is a pale highlight (white at 35%);
- elements with `data-layer="back"` go behind the body, the others in front of it.

```js
{
  id: 'omain',
  pack: 'https://example.com/omain.json',
  color: '#ea86dc',
  mini: `
    <path data-layer="back" class="tone" d="M8 15L9.5-2.5L21 5Z"/>
    <path data-layer="back" class="tone" d="M42 15L40.5-2.5L29 5Z"/>
    <path data-layer="back" class="inner" d="M10.5 9.5L11.2 1.5L16.5 5.5Z"/>
    <path data-layer="back" class="inner" d="M39.5 9.5L38.8 1.5L33.5 5.5Z"/>`,
}
```

### Styling

The styles are added with `document.adoptedStyleSheets` (so routers that rewrite `<head>`, like swup, can't remove them), and come after the page's own. Tune the mascot with custom properties on `:root` or any ancestor:

| Property | Default | |
| --- | --- | --- |
| `--tmh-size` | `100px` | Size of the avatar. |
| `--tmh-size-small` | `72px` | Size of the avatar on screens up to 640px wide. |
| `--tmh-z` | `35` | `z-index`. |
| `--tmh-button-bg` | white, 85% | Background of the round collapse button. |
| `--tmh-button-color` | `#555` | Its icon color. |

`prefers-reduced-motion` is respected: she follows the pointer directly, with no glide, wobble, morph or crazy run.

## Development

```sh
bun test
bun run types   # regenerate throw-my-head.d.ts after changing the JSDoc
```

The tests cover the pure functions (physics, positions, picking a character). To try the demo locally, serve the folder over http, e.g. `python3 -m http.server`. `record.html` is a bare stage for recording clips like the one above: she starts in the middle of the window, and <kbd>R</kbd> springs her back there, so a take can end on its first frame.

## License

- Code: [MIT](LICENSE).
- The character Original Main (沃利杰诺·梅因) and her avatar pack, used in the demo (`https://r2.epb.wiki/bot-avatars/omain.json`): © [dragon-fish](https://www.epb.wiki/about), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Please use your own character on your site.
