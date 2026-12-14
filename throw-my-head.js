// throw-my-head: a squishy <bot-avatar> mascot you can drag, fling and shake.
// https://github.com/dragon-fish/throw-my-head · MIT License
//
// Needs @bot-avatar/core loaded on the page (it defines <bot-avatar>). Units: px and ms.

// ---- Physics (pure, exported for the tests) -----------------------------------------------

/** @typedef {{ t: number, x: number, y: number }} Sample */
/** @typedef {{ x: number, y: number, vx: number, vy: number }} Body */

const VELOCITY_WINDOW = 80 // ms of pointer history that counts for the release velocity
const MAX_SPEED = 4 // px/ms

/**
 * Velocity at release, from the samples of the last VELOCITY_WINDOW ms.
 * @param {readonly Sample[]} samples
 * @returns {{ vx: number, vy: number }}
 */
export const releaseVelocity = (samples) => {
  const last = samples[samples.length - 1]
  if (!last) return { vx: 0, vy: 0 }
  const first = samples.find((s) => last.t - s.t <= VELOCITY_WINDOW) ?? last
  const dt = last.t - first.t
  if (dt <= 0) return { vx: 0, vy: 0 }
  let vx = (last.x - first.x) / dt
  let vy = (last.y - first.y) / dt
  const speed = Math.hypot(vx, vy)
  if (speed > MAX_SPEED) {
    vx *= MAX_SPEED / speed
    vy *= MAX_SPEED / speed
  }
  return { vx, vy }
}

const FRICTION = 0.9 // velocity kept per 16ms frame
const BOUNCE = 0.45 // velocity kept (and reversed) when hitting a viewport edge
const MIN_SPEED = 0.03 // px/ms: below this the motion stops

/**
 * Advance a glide by dt ms inside [0, maxX] × [0, maxY] (top-left corner of the box).
 * Edges bounce the box back with some loss. hitX / hitY: the velocity at the moment it
 * struck an edge this step (0 = no hit on that axis). `done` once it has (nearly) stopped.
 * @param {Body} g
 * @param {number} dt
 * @param {number} maxX
 * @param {number} maxY
 * @returns {Body & { hitX: number, hitY: number, done: boolean }}
 */
export const stepGlide = (g, dt, maxX, maxY) => {
  let { x, y, vx, vy } = g
  let hitX = 0
  let hitY = 0
  x += vx * dt
  y += vy * dt
  if (x < 0 || x > maxX) {
    x = x < 0 ? 0 : maxX
    hitX = vx
    vx = -vx * BOUNCE
  }
  if (y < 0 || y > maxY) {
    y = y < 0 ? 0 : maxY
    hitY = vy
    vy = -vy * BOUNCE
  }
  const keep = Math.pow(FRICTION, dt / 16)
  vx *= keep
  vy *= keep
  return { x, y, vx, vy, hitX, hitY, done: Math.hypot(vx, vy) < MIN_SPEED }
}

const SQUASH_BASE = 0.08 // even a soft bump shows
const SQUASH_PER_SPEED = 0.18 // extra squash per px/ms of impact speed
const MAX_SQUASH = 0.3
const MIN_IMPACT = 0.15 // px/ms: slower touches do not squash

/**
 * Keyframes for being squashed against a wall: flattened toward the wall on the impact axis
 * (bulging on the other), then a small rebound. The edge touching the wall stays put, so
 * the face presses into the wall instead of shrinking away from it. Composite with 'add'.
 * Returns null for touches too soft to show.
 * @param {number} hitX
 * @param {number} hitY
 * @param {number} w
 * @param {number} h
 * @returns {Keyframe[] | null}
 */
export const squashKeyframes = (hitX, hitY, w, h) => {
  const horizontal = Math.abs(hitX) >= Math.abs(hitY)
  const speed = horizontal ? Math.abs(hitX) : Math.abs(hitY)
  if (speed < MIN_IMPACT) return null
  const a = Math.min(SQUASH_BASE + speed * SQUASH_PER_SPEED, MAX_SQUASH)
  // Wall side: +1 right/bottom, -1 left/top. Scaling about the center moves that edge by
  // size/2 × (1 - scale); translate it back onto the wall.
  const side = Math.sign(horizontal ? hitX : hitY)
  /** @param {number} squash */
  const frame = (squash) => {
    const across = 1 + squash * 0.5
    const along = 1 - squash
    const shift = (side * ((horizontal ? w : h) / 2) * squash).toFixed(2)
    return horizontal
      ? `translateX(${shift}px) scale(${along.toFixed(3)}, ${across.toFixed(3)})`
      : `translateY(${shift}px) scale(${across.toFixed(3)}, ${along.toFixed(3)})`
  }
  return [
    { transform: frame(0) },
    { transform: frame(a), offset: 0.3 },
    { transform: frame(-a * 0.3), offset: 0.65 },
    { transform: frame(0) },
  ]
}

const SHAKE_STROKE = 14 // px the pointer must pull back from its furthest point to count
const SHAKE_WINDOW = 900 // ms
const SHAKE_REVERSALS = 4

/**
 * Feed pointer positions during a drag; push() returns true when the pointer has turned
 * around (on either axis) SHAKE_REVERSALS times within SHAKE_WINDOW ms. A turn counts only
 * after pulling back SHAKE_STROKE px from the furthest point, so pointer jitter during an
 * ordinary drag never adds up.
 */
export const createShakeDetector = () => {
  /** @type {{ dir: number, ext: number }[]} */
  let axes = []
  /** @type {number[]} */
  let reversals = []

  return {
    reset() {
      axes = []
      reversals = []
    },
    /** @param {Sample} s */
    push(s) {
      const values = [s.x, s.y]
      if (!axes.length) {
        axes = values.map((v) => ({ dir: 0, ext: v }))
        return false
      }
      axes.forEach((a, i) => {
        const v = values[i]
        if (!a.dir) {
          if (Math.abs(v - a.ext) >= SHAKE_STROKE) Object.assign(a, { dir: Math.sign(v - a.ext), ext: v })
        } else if ((v - a.ext) * a.dir > 0) {
          a.ext = v
        } else if (Math.abs(v - a.ext) >= SHAKE_STROKE) {
          reversals.push(s.t)
          Object.assign(a, { dir: -a.dir, ext: v })
        }
      })
      reversals = reversals.filter((t) => s.t - t <= SHAKE_WINDOW)
      if (reversals.length >= SHAKE_REVERSALS) {
        reversals = []
        return true
      }
      return false
    },
  }
}

// Underdamped spring (~3.5Hz, damping ratio ~0.45): trails the pointer and overshoots a little.
const SPRING_K = 0.0005 // 1/ms²
const SPRING_C = 0.02 // 1/ms

/**
 * Pull a body toward (tx, ty) for dt ms, integrated in ≤8ms substeps.
 * @param {Body} b
 * @param {number} tx
 * @param {number} ty
 * @param {number} dt
 * @returns {Body}
 */
export const stepSpring = (b, tx, ty, dt) => {
  let { x, y, vx, vy } = b
  for (let left = dt; left > 0; left -= 8) {
    const h = Math.min(8, left)
    vx += (SPRING_K * (tx - x) - SPRING_C * vx) * h
    vy += (SPRING_K * (ty - y) - SPRING_C * vy) * h
    x += vx * h
    y += vy * h
  }
  return { x, y, vx, vy }
}

/**
 * Whether a spring body has settled on its target.
 * @param {Body} b
 * @param {number} tx
 * @param {number} ty
 */
export const springSettled = (b, tx, ty) =>
  Math.hypot(tx - b.x, ty - b.y) < 0.5 && Math.hypot(b.vx, b.vy) < MIN_SPEED

const STRETCH_PER_SPEED = 0.09 // stretch per px/ms
const MAX_STRETCH = 0.22
const TILT_PER_SPEED = 7 // deg per px/ms of horizontal speed
const MAX_TILT = 14

/**
 * Jelly deformation for a body moving at (vx, vy): stretched along the motion and squeezed
 * across it (area roughly kept), leaning into horizontal motion. '' at rest.
 * @param {number} vx
 * @param {number} vy
 */
export const jellyTransform = (vx, vy) => {
  const speed = Math.hypot(vx, vy)
  if (speed < MIN_SPEED) return ''
  const s = Math.min(speed * STRETCH_PER_SPEED, MAX_STRETCH)
  const angle = (Math.atan2(vy, vx) * 180) / Math.PI
  const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, vx * TILT_PER_SPEED))
  return (
    `rotate(${tilt.toFixed(2)}deg) rotate(${angle.toFixed(2)}deg) ` +
    `scale(${(1 + s).toFixed(3)}, ${(1 / (1 + s)).toFixed(3)}) rotate(${(-angle).toFixed(2)}deg)`
  )
}

/** @typedef {{ x: number, y: number, heading: number, turn: number }} Crazy */

const CRAZY_SPEED = 1.4 // px/ms
// The turning rate is a mean-reverting random walk: it wanders around straight ahead, about
// ±0.0015 rad/ms (~90°/s) typically, so she runs in curves that keep changing.
const CRAZY_TURN_JITTER = 0.00026 // random change in the turning rate, rad/ms per √ms
const CRAZY_MAX_TURN = 0.004 // rad/ms: the tightest curve
const CRAZY_TURN_KEEP = 0.995 // turning rate kept per ms (drifts back toward straight)

/**
 * Advance a crazy run by dt ms inside [0, maxX] × [0, maxY]: constant speed along a heading
 * whose turning rate wanders at random, so she runs in curves. Walls reflect her without loss.
 * hitX / hitY: the velocity at the moment she struck an edge this step (0 = no hit).
 * @param {Crazy} c
 * @param {number} dt
 * @param {number} maxX
 * @param {number} maxY
 * @param {() => number} [random]
 * @returns {Crazy & { vx: number, vy: number, hitX: number, hitY: number }}
 */
export const stepCrazy = (c, dt, maxX, maxY, random = Math.random) => {
  let { x, y, heading, turn } = c
  turn += (random() - 0.5) * 2 * CRAZY_TURN_JITTER * Math.sqrt(dt)
  turn *= Math.pow(CRAZY_TURN_KEEP, dt)
  turn = Math.max(-CRAZY_MAX_TURN, Math.min(CRAZY_MAX_TURN, turn))
  heading += turn * dt
  let vx = Math.cos(heading) * CRAZY_SPEED
  let vy = Math.sin(heading) * CRAZY_SPEED
  x += vx * dt
  y += vy * dt
  let hitX = 0
  let hitY = 0
  if (x < 0 || x > maxX) {
    x = x < 0 ? 0 : maxX
    hitX = vx
    vx = -vx
  }
  if (y < 0 || y > maxY) {
    y = y < 0 ? 0 : maxY
    hitY = vy
    vy = -vy
  }
  if (hitX || hitY) heading = Math.atan2(vy, vx)
  return { x, y, heading, turn, vx, vy, hitX, hitY }
}

// ---- Position: distances from the two nearest viewport edges -------------------------------
// So she keeps hugging her corner when the window resizes or she changes size (collapsed).

/** @typedef {{ h: 'l' | 'r', x: number, v: 't' | 'b', y: number }} Anchor */

/** @param {number} n @param {number} max */
const fit = (n, max) => Math.min(Math.max(0, n), Math.max(0, max))

/**
 * Keep a box of w×h fully inside a vw×vh viewport.
 * @param {Anchor} a @param {number} w @param {number} h @param {number} vw @param {number} vh
 * @returns {Anchor}
 */
export const clampAnchor = (a, w, h, vw, vh) => ({ h: a.h, x: fit(a.x, vw - w), v: a.v, y: fit(a.y, vh - h) })

/**
 * Anchor for a box whose top-left corner is at (left, top), measured from its nearest edges.
 * @param {number} left @param {number} top @param {number} w @param {number} h
 * @param {number} vw @param {number} vh
 * @returns {Anchor}
 */
export const anchorFromRect = (left, top, w, h, vw, vh) => {
  const l = fit(left, vw - w)
  const t = fit(top, vh - h)
  const toLeft = l + w / 2 < vw / 2
  const toTop = t + h / 2 < vh / 2
  return {
    h: toLeft ? 'l' : 'r',
    x: toLeft ? l : vw - l - w,
    v: toTop ? 't' : 'b',
    y: toTop ? t : vh - t - h,
  }
}

// ---- Picking a character ---------------------------------------------------------------------

/**
 * Shuffle-bag pick: draw from the items not yet seen in the current round; once every item
 * has been seen, start a new round. The new round never opens with the item that closed the
 * previous one, so there is no back-to-back repeat across the boundary either.
 * Returns the pick and the updated `seen` list (to persist).
 * @template T
 * @param {readonly T[]} pool
 * @param {readonly T[]} seen
 * @param {() => number} [random]
 * @returns {{ pick: T, seen: T[] }}
 */
export const pickUnseen = (pool, seen, random = Math.random) => {
  if (!pool.length) throw new Error('pickUnseen: empty pool')
  let round = seen.filter((x) => pool.includes(x))
  let candidates = pool.filter((x) => !round.includes(x))
  if (!candidates.length) {
    const last = round[round.length - 1]
    round = []
    candidates = pool.length > 1 ? pool.filter((x) => x !== last) : [...pool]
  }
  const pick = candidates[Math.floor(random() * candidates.length)]
  return { pick, seen: [...round, pick] }
}

// ---- The mascot ------------------------------------------------------------------------------

const CSS = /* css */ `
/* Adopted sheets come after the page's own, so these rules win ties: pages tune the mascot
   through the custom properties instead (set on :root or any ancestor). */
.tmh {
  position: fixed; left: 16px; bottom: 16px; z-index: var(--tmh-z, 35);
  width: var(--tmh-size, 100px); height: var(--tmh-size, 100px);
  touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab;
  transition: opacity .3s, translate .4s cubic-bezier(.2,.8,.2,1), visibility 0s;
}
/* visibility on the outermost box, so the hidden mascot never catches clicks. */
.tmh.tmh-away { opacity: 0; translate: 0 24px; visibility: hidden; transition: opacity .3s, translate .4s, visibility 0s .4s; }
.tmh.tmh-dragging { cursor: grabbing; transition: none; }
@media (max-width: 640px) { .tmh:not(.tmh-collapsed) { width: var(--tmh-size-small, 72px); height: var(--tmh-size-small, 72px); } }

.tmh-avatar { width: 100%; height: 100%; transform-origin: 50% 50%; filter: drop-shadow(0 6px 10px rgb(0 0 0 / .18)); }
.tmh-avatar bot-avatar { display: block; position: relative; width: 100%; aspect-ratio: 1; }
/* core 0.1.x puts its own base rules for the canvas in <head>, where SPA routers that sync
   <head> (swup's head plugin, …) remove them; the canvas then shows at its pixel size. */
.tmh-avatar bot-avatar > canvas {
  position: absolute; inset: calc(-1 * var(--bot-avatar-bleed, 0%));
  width: calc(100% + 2 * var(--bot-avatar-bleed, 0%)); height: auto; aspect-ratio: 1; pointer-events: none;
}

.tmh-hide {
  position: absolute; top: 6px; right: 6px; display: grid; place-items: center;
  width: 22px; height: 22px; padding: 0; border: 0; border-radius: 999px;
  background: var(--tmh-button-bg, rgb(255 255 255 / .85)); color: var(--tmh-button-color, #555); box-shadow: 0 1px 4px rgb(0 0 0 / .15);
  cursor: pointer; opacity: 0; transition: opacity .2s;
}
.tmh-hide svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.tmh:hover .tmh-hide, .tmh-hide:focus-visible { opacity: 1; }
@media (hover: none) { .tmh-hide { opacity: .8; } }
.tmh.tmh-toggling .tmh-hide { visibility: hidden; }

/* Collapsed: a little mochi with the bean face's capsule eyes, set above center. */
.tmh-mini { display: none; transform-origin: 50% 50%; width: 100%; height: 100%; padding: 0; border: 0; background: none; cursor: inherit; }
.tmh-mini svg { display: block; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 3px 6px rgb(0 0 0 / .22)); }
.tmh-mini .tmh-body { fill: var(--tmh-color); }
.tmh-mini .tone { fill: var(--tmh-color); stroke: var(--tmh-color); stroke-width: 2; stroke-linejoin: round; }
.tmh-mini .inner { fill: #fff; opacity: .35; }
.tmh-mini .tmh-cheeks { fill: #fff; opacity: .35; transition: translate .18s ease-out; }
/* translate: pointer tracking (in viewBox units); transform: blinks. */
.tmh-mini .tmh-eyes { fill: #fff; transform-box: fill-box; transform-origin: center; transition: translate .18s ease-out; }
.tmh-mini .tmh-eyes rect { transform-box: fill-box; transform-origin: center; transition: rotate .15s ease-out; }
/* Angry: capsule eyes slant into \\ / */
.tmh.tmh-angry .tmh-eyes rect:first-child { rotate: -32deg; }
.tmh.tmh-angry .tmh-eyes rect:last-child { rotate: 32deg; }

.tmh.tmh-collapsed { width: 50px; height: 42px; }
.tmh.tmh-collapsed .tmh-avatar, .tmh.tmh-collapsed .tmh-hide { display: none; }
.tmh.tmh-collapsed .tmh-mini { display: grid; }
`

/** @type {CSSStyleSheet | undefined} */
let sheet

// Adopted, not a <style> in <head>: routers that sync <head> on navigation (e.g. swup's
// head plugin) would remove a <style> tag.
const adoptStyles = () => {
  if (!sheet) {
    sheet = new CSSStyleSheet()
    sheet.replaceSync(CSS)
  }
  if (!document.adoptedStyleSheets.includes(sheet))
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const MINI_HTML = `
<svg viewBox="0 0 50 42" aria-hidden="true">
  <g class="tmh-back"></g>
  <path class="tmh-body" d="M25 2C40 2 49 13 49 26C49 36 40 41 25 41C10 41 1 36 1 26C1 13 10 2 25 2Z"/>
  <g class="tmh-front"></g>
  <g class="tmh-cheeks"><ellipse cx="10.5" cy="27" rx="4.2" ry="2.4"/><ellipse cx="39.5" cy="27" rx="4.2" ry="2.4"/></g>
  <g class="tmh-eyes"><rect x="14.6" y="11" width="4.8" height="11.5" rx="2.4"/><rect x="30.6" y="11" width="4.8" height="11.5" rx="2.4"/></g>
</svg>`

/**
 * @typedef {object} Character
 * @property {string} id Remembered (in sessionStorage) to avoid repeats.
 * @property {string} pack URL of the bot-avatar pack (.json).
 * @property {string} color The collapsed button's body color.
 * @property {string} [mini] SVG markup for the collapsed button, on its 50×42 viewBox: ears,
 *   horns… `class="tone"` fills with `color`, `class="inner"` is a pale highlight, and
 *   elements with `data-layer="back"` go behind the body (the rest in front of it).
 * @property {number} [miniScale] Scale of the whole collapsed button, body included. Default 1;
 *   below 1 for a character whose `mini` reaches past the body, so that she takes up as much
 *   room as the others.
 */

/**
 * @typedef {object} MascotOptions
 * @property {Character[]} characters One is picked per page load, no repeats until all have shown.
 * @property {HTMLElement} [container] Default: document.body.
 * @property {string} [storageKey] Prefix for the localStorage / sessionStorage keys.
 * @property {boolean} [hidden] Start hidden (see setHidden). The avatar is not created, nor its
 *   pack loaded, until she is first shown expanded.
 * @property {{ poke?: string, collapse?: string, expand?: string }} [labels] Tooltip and
 *   accessible labels. Default: 'Poke me', 'Collapse', 'Expand'.
 */

/**
 * @typedef {HTMLElement & { track: string | null, idle: string | number[] | null,
 *   play(name: string): Promise<void> }} BotAvatarElement
 */

const DRAG_THRESHOLD = 5 // px of movement before a press becomes a drag
const FLING_SPEED = 0.35 // px/ms at release to throw instead of settling
const AVATAR_SHADOW = 'drop-shadow(0 6px 10px rgb(0 0 0 / 0.18))'

/** @param {Storage} store @param {string} key */
const readJSON = (store, key) => {
  try {
    return JSON.parse(store.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

/** @param {Storage} store @param {string} key @param {unknown} value */
const writeJSON = (store, key, value) => {
  try {
    if (value === null) store.removeItem(key)
    else store.setItem(key, JSON.stringify(value))
  } catch {}
}

/**
 * Put the mascot on the page.
 * @param {MascotOptions} options
 * @returns {{
 *   element: HTMLElement,
 *   character: Character,
 *   moveTo(x: number, y: number): void,
 *   setCollapsed(collapsed: boolean): Promise<void>,
 *   setHidden(hidden: boolean): void,
 *   crazy(duration?: number): void,
 *   calmDown(): void,
 *   destroy(): void,
 * }}
 */
export const createMascot = ({
  characters,
  container = document.body,
  storageKey = 'throw-my-head',
  hidden: startHidden = false,
  labels = {},
}) => {
  if (!characters?.length) throw new Error('throw-my-head: `characters` must list at least one character')
  adoptStyles()

  const ac = new AbortController()
  const { signal } = ac
  /** @type {Set<number>} */
  const timers = new Set()
  /** @param {() => void} fn @param {number} ms */
  const later = (fn, ms) => {
    const id = setTimeout(() => (timers.delete(id), fn()), ms)
    timers.add(id)
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const noHover = matchMedia('(hover: none)')

  // ---- Character ----
  const seenKey = `${storageKey}:seen`
  const seen = readJSON(sessionStorage, seenKey)
  const ids = characters.map((c) => c.id)
  const picked = pickUnseen(ids, Array.isArray(seen) ? seen : [])
  writeJSON(sessionStorage, seenKey, picked.seen)
  const character = /** @type {Character} */ (characters.find((c) => c.id === picked.pick))

  // ---- DOM ----
  const root = document.createElement('div')
  root.className = 'tmh tmh-away'
  root.style.setProperty('--tmh-color', character.color)
  root.innerHTML = `
    <div class="tmh-avatar"></div>
    <button class="tmh-hide" type="button">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8"/></svg>
    </button>
    <button class="tmh-mini" type="button">${MINI_HTML}</button>`
  const slot = /** @type {HTMLElement} */ (root.querySelector('.tmh-avatar'))
  const mini = /** @type {HTMLElement} */ (root.querySelector('.tmh-mini'))
  const hide = /** @type {HTMLElement} */ (root.querySelector('.tmh-hide'))
  const eyes = /** @type {SVGGElement} */ (root.querySelector('.tmh-eyes'))
  const cheeks = /** @type {SVGGElement} */ (root.querySelector('.tmh-cheeks'))
  const text = { poke: 'Poke me', collapse: 'Collapse', expand: 'Expand', ...labels }
  slot.title = text.poke
  hide.setAttribute('aria-label', text.collapse)
  mini.setAttribute('aria-label', text.expand)
  if (character.mini) {
    const parsed = document.createElementNS(SVG_NS, 'g')
    parsed.innerHTML = character.mini
    const back = /** @type {Element} */ (root.querySelector('.tmh-back'))
    const front = /** @type {Element} */ (root.querySelector('.tmh-front'))
    for (const el of [...parsed.children]) (el.getAttribute('data-layer') === 'back' ? back : front).append(el)
  }
  // On the <svg>, not the button: the button's transform carries the jelly and the morph.
  if (character.miniScale) /** @type {SVGElement} */ (mini.firstElementChild).style.scale = String(character.miniScale)
  container.append(root)

  // ---- State ----
  const posKey = `${storageKey}:pos`
  const collapsedKey = `${storageKey}:collapsed`
  let collapsed = readJSON(localStorage, collapsedKey) === true
  /** @type {Anchor} */
  let anchor = readJSON(localStorage, posKey) ?? { h: 'l', x: 16, v: 'b', y: 16 }
  /** @type {BotAvatarElement | null} */
  let avatar = null

  const applyAnchor = () => {
    const a = clampAnchor(anchor, root.offsetWidth, root.offsetHeight, innerWidth, innerHeight)
    // 'auto', not '': clearing would fall back to the stylesheet's default corner.
    root.style.left = a.h === 'l' ? `${a.x}px` : 'auto'
    root.style.right = a.h === 'r' ? `${a.x}px` : 'auto'
    root.style.top = a.v === 't' ? `${a.y}px` : 'auto'
    root.style.bottom = a.v === 'b' ? `${a.y}px` : 'auto'
  }
  addEventListener('resize', applyAnchor, { signal })

  let hidden = startHidden

  // The avatar (and its pack) loads only once she is first shown expanded.
  const render = () => {
    root.classList.toggle('tmh-collapsed', collapsed)
    applyAnchor()
    if (!collapsed && !hidden && !avatar) {
      avatar = /** @type {BotAvatarElement} */ (document.createElement('bot-avatar'))
      avatar.setAttribute('pack', character.pack)
      avatar.setAttribute('track', 'page')
      slot.append(avatar)
      startGlancing(avatar)
    }
  }

  // Touch devices have no pointer to follow: glance somewhere new between touches.
  /** @param {BotAvatarElement} el */
  const startGlancing = (el) => {
    if (!noHover.matches || reducedMotion.matches) return
    let touching = false
    addEventListener('touchstart', () => ((touching = true), (el.track = 'page')), { passive: true, signal })
    addEventListener('touchend', () => (touching = false), { passive: true, signal })
    const id = setInterval(() => {
      if (touching || collapsed || hidden || document.hidden) return
      el.track = null
      el.idle = [Math.round(Math.random() * 40 - 20), Math.round(Math.random() * 20 - 12)]
    }, 2600)
    signal.addEventListener('abort', () => clearInterval(id))
  }

  // ---- Collapsed button: eyes that follow the pointer, and blink ----
  const EYE_RANGE = { x: 5, y: 3.5 } // viewBox units
  /** @param {number} px @param {number} py */
  const lookAt = (px, py) => {
    const r = root.getBoundingClientRect()
    const dx = px - (r.left + r.width / 2)
    const dy = py - (r.top + r.height / 2)
    const d = Math.hypot(dx, dy) || 1
    const reach = Math.min(1, d / 240) // full deflection from ~240px away
    const x = (dx / d) * reach * EYE_RANGE.x
    const y = (dy / d) * reach * EYE_RANGE.y
    eyes.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`
    // Cheeks follow at half the distance: a hint of the face turning.
    cheeks.style.translate = `${(x / 2).toFixed(2)}px ${(y / 2).toFixed(2)}px`
  }
  let lookFrame = 0
  addEventListener(
    'pointermove',
    (e) => {
      if (!collapsed || hidden || lookFrame) return
      lookFrame = requestAnimationFrame(() => {
        lookFrame = 0
        lookAt(e.clientX, e.clientY)
      })
    },
    { passive: true, signal },
  )
  document.documentElement.addEventListener(
    'pointerleave',
    () => {
      eyes.style.translate = ''
      cheeks.style.translate = ''
    },
    { signal },
  )

  const scheduleBlink = () =>
    later(() => {
      if (collapsed && !hidden && !document.hidden && !reducedMotion.matches) {
        eyes.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(0.1)' }, { transform: 'scaleY(1)' }], {
          duration: 220,
          easing: 'ease-in-out',
        })
        if (noHover.matches) {
          const r = root.getBoundingClientRect()
          lookAt(r.left + (Math.random() - 0.5) * 600, r.top + (Math.random() - 0.5) * 400)
        }
      }
      scheduleBlink()
    }, 2500 + Math.random() * 3500)
  scheduleBlink()

  // ---- Collapse / expand ----
  // A cross-fade morph: the outgoing form keeps its old box and travels, scaling and blurring
  // out, onto the incoming form's box; the incoming form starts on the old box and settles
  // into its own with a jelly wobble. Uniform scale (width ratio) about the centers, so the
  // faces never stretch. Filter lists must keep the same functions in every keyframe.
  let toggling = false

  /** @param {boolean} next */
  const persistCollapsed = (next) => {
    collapsed = next
    writeJSON(localStorage, collapsedKey, next || null)
    render()
  }

  /** @param {boolean} next */
  const setCollapsed = async (next) => {
    if (toggling || next === collapsed) return
    if (reducedMotion.matches) return persistCollapsed(next)
    toggling = true
    root.classList.add('tmh-toggling')

    const out = next ? slot : mini
    const inn = next ? mini : slot
    const from = out.getBoundingClientRect()
    persistCollapsed(next)
    const box = root.getBoundingClientRect()
    const to = inn.getBoundingClientRect()

    // The styles now hide `out`: pin it, visible, on its old box until it has faded away.
    Object.assign(out.style, {
      display: 'block',
      position: 'absolute',
      left: `${from.left - box.left}px`,
      top: `${from.top - box.top}px`,
      width: `${from.width}px`,
      height: `${from.height}px`,
    })

    const k = to.width / from.width
    const dx = to.left + to.width / 2 - (from.left + from.width / 2)
    const dy = to.top + to.height / 2 - (from.top + from.height / 2)
    /** @param {number} x @param {number} y @param {number} sx @param {number} [sy] */
    const tf = (x, y, sx, sy = sx) => `translate(${x}px, ${y}px) scale(${sx}, ${sy})`
    /** @param {HTMLElement} el @param {number} px */
    const blur = (el, px) => (el === slot ? `${AVATAR_SHADOW} blur(${px}px)` : `blur(${px}px)`)

    await Promise.all([
      out.animate(
        [
          { transform: tf(0, 0, 1), opacity: 1, filter: blur(out, 0) },
          { transform: tf(dx, dy, k), opacity: 0, filter: blur(out, 6) },
        ],
        { duration: 360, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' },
      ).finished,
      inn.animate(
        [
          { transform: tf(-dx, -dy, 1 / k), opacity: 0, filter: blur(inn, 6) },
          { transform: tf(0, 0, 1.08, 0.94), opacity: 1, filter: blur(inn, 0), offset: 0.55 },
          { transform: tf(0, 0, 0.96, 1.04), offset: 0.75 },
          { transform: tf(0, 0, 1.01, 0.99), offset: 0.9 },
          { transform: tf(0, 0, 1), opacity: 1, filter: blur(inn, 0) },
        ],
        { duration: 560, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' },
      ).finished,
    ]).catch(() => {}) // cancelled by destroy()

    out.removeAttribute('style')
    out.getAnimations().forEach((a) => a.cancel())
    root.classList.remove('tmh-toggling')
    toggling = false
  }

  // ---- Poke, anger ----
  /** @type {number[]} */
  let pokes = []
  // 4 pokes within 2s make her cross; 10 within 3s drive her crazy.
  const poke = () => {
    if (!avatar) return
    const now = Date.now()
    pokes = pokes.filter((t) => now - t < 3000).concat(now)
    if (pokes.length >= 10) {
      pokes = []
      crazy()
      return
    }
    void avatar.play(pokes.filter((t) => now - t < 2000).length >= 4 ? 'angry' : 'happy')
  }

  // Shaken while dragged: she gets cross (the collapsed button slants its eyes and shudders).
  let lastAngry = 0
  const getAngry = () => {
    const now = Date.now()
    if (now - lastAngry < 1500) return
    lastAngry = now
    if (!collapsed) {
      void avatar?.play('angry')
      return
    }
    root.classList.add('tmh-angry')
    later(() => root.classList.remove('tmh-angry'), 1400)
    mini.animate(
      [0, -3, 3, -3, 3, -2, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 420 },
    )
  }

  // ---- Motion: one physics loop for dragging, throwing and settling ----
  // While dragged she trails the pointer on a spring (not glued to it); thrown, she glides
  // with friction and bounces off the edges; let go slowly, the spring settles her with a
  // small overshoot. The face jiggles with the velocity throughout (on the inner forms, so
  // the root's box and the stored position stay undeformed).
  // Positions come from offsetLeft/Top: getBoundingClientRect would include the jiggle.
  /** @type {Body} */
  const body = { x: 0, y: 0, vx: 0, vy: 0 }
  /** @type {{ x: number, y: number } | null} spring target; null = gliding */
  let target = null
  let motionFrame = 0
  let lastTick = 0

  const bounds = () => ({
    maxX: Math.max(0, innerWidth - root.offsetWidth),
    maxY: Math.max(0, innerHeight - root.offsetHeight),
  })

  const place = () => {
    anchor = anchorFromRect(body.x, body.y, root.offsetWidth, root.offsetHeight, innerWidth, innerHeight)
    applyAnchor()
    const jelly = jellyTransform(body.vx, body.vy)
    slot.style.transform = jelly
    mini.style.transform = jelly
  }

  const savePosition = () => {
    anchor = { ...anchor, x: Math.round(anchor.x), y: Math.round(anchor.y) }
    writeJSON(localStorage, posKey, anchor)
  }

  // Squashed against a viewport edge for a moment, composited on top of the jelly.
  /** @param {number} hitX @param {number} hitY */
  const squash = (hitX, hitY) => {
    const el = collapsed ? mini : slot
    const frames = squashKeyframes(hitX, hitY, el.offsetWidth, el.offsetHeight)
    if (frames) el.animate(frames, { duration: 320, easing: 'ease-out', composite: 'add' })
  }

  // ---- Crazy: running around the screen in wandering curves ----
  /** @type {{ until: number, heading: number, turn: number } | null} */
  let crazyRun = null

  const crazy = (duration = 6000) => {
    if (reducedMotion.matches || drag) return
    if (!motionFrame) Object.assign(body, { x: root.offsetLeft, y: root.offsetTop, vx: 0, vy: 0 })
    target = null
    crazyRun = { until: performance.now() + duration, heading: Math.random() * Math.PI * 2, turn: 0 }
    if (collapsed) root.classList.add('tmh-angry')
    else void avatar?.play('angry')
    startMotion()
  }

  // Back to an ordinary glide: friction brings her to a stop.
  const calmDown = () => {
    if (!crazyRun) return
    crazyRun = null
    root.classList.remove('tmh-angry')
  }

  /** @param {number} now */
  const tick = (now) => {
    // A rAF timestamp is the frame's start, which can precede the performance.now() taken when
    // the loop was started: never step backwards (crazy's √dt would turn everything to NaN).
    const dt = Math.max(0, Math.min(now - lastTick, 32))
    lastTick = now
    const { maxX, maxY } = bounds()
    let done = false
    if (crazyRun && now >= crazyRun.until) calmDown()
    if (crazyRun) {
      const c = stepCrazy({ x: body.x, y: body.y, ...crazyRun }, dt, maxX, maxY)
      Object.assign(body, { x: c.x, y: c.y, vx: c.vx, vy: c.vy })
      crazyRun.heading = c.heading
      crazyRun.turn = c.turn
      if (c.hitX || c.hitY) squash(c.hitX, c.hitY)
    } else if (target) {
      Object.assign(body, stepSpring(body, target.x, target.y, dt))
      // Dragged into an edge: stop there (the spring overshoot would push through it).
      let hitX = 0
      let hitY = 0
      if (body.x < 0 || body.x > maxX) {
        hitX = body.vx
        body.vx = 0
        body.x = Math.min(Math.max(body.x, 0), maxX)
      }
      if (body.y < 0 || body.y > maxY) {
        hitY = body.vy
        body.vy = 0
        body.y = Math.min(Math.max(body.y, 0), maxY)
      }
      if (hitX || hitY) squash(hitX, hitY)
      done = !drag && springSettled(body, target.x, target.y)
    } else {
      const g = stepGlide(body, dt, maxX, maxY)
      Object.assign(body, { x: g.x, y: g.y, vx: g.vx, vy: g.vy })
      if (g.hitX || g.hitY) squash(g.hitX, g.hitY)
      done = g.done
    }
    if (done) {
      Object.assign(body, { vx: 0, vy: 0 })
      place()
      motionFrame = 0
      savePosition()
      return
    }
    place()
    motionFrame = requestAnimationFrame(tick)
  }

  const startMotion = () => {
    if (motionFrame) return
    lastTick = performance.now()
    motionFrame = requestAnimationFrame(tick)
  }

  // ---- Drag ----
  const shake = createShakeDetector()
  /** @type {{ id: number, sx: number, sy: number, ox: number, oy: number, moved: boolean, samples: Sample[] } | null} */
  let drag = null

  root.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || hide.contains(/** @type {Node} */ (e.target))) return
      calmDown() // caught her
      if (!motionFrame) Object.assign(body, { x: root.offsetLeft, y: root.offsetTop, vx: 0, vy: 0 })
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: root.offsetLeft, oy: root.offsetTop, moved: false, samples: [] }
      shake.reset()
      // Mouse: no native drag-and-drop or text selection may start from here (either would
      // swallow the pointerup and leave her stuck to the cursor).
      if (e.pointerType === 'mouse') e.preventDefault()
      root.setPointerCapture(e.pointerId)
    },
    { signal },
  )

  root.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || e.pointerId !== drag.id) return
      // The release was missed (outside the window, trackpad drag lock…): end the drag now.
      if (e.pointerType === 'mouse' && e.buttons === 0) return endDrag(e)
      const dx = e.clientX - drag.sx
      const dy = e.clientY - drag.sy
      if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
      if (!drag.moved) root.classList.add('tmh-dragging')
      drag.moved = true
      const sample = { t: e.timeStamp, x: e.clientX, y: e.clientY }
      drag.samples = drag.samples.filter((s) => sample.t - s.t <= 120).concat(sample)
      if (shake.push(sample)) getAngry()
      const { maxX, maxY } = bounds()
      target = {
        x: Math.min(Math.max(drag.ox + dx, 0), maxX),
        y: Math.min(Math.max(drag.oy + dy, 0), maxY),
      }
      if (reducedMotion.matches) {
        Object.assign(body, { ...target, vx: 0, vy: 0 })
        place()
      } else {
        startMotion()
      }
    },
    { signal },
  )

  /** @param {PointerEvent | Event} e */
  const endDrag = (e) => {
    const pe = /** @type {PointerEvent} */ (e)
    if (!drag || (pe.pointerId !== drag.id && e.type !== 'blur')) return
    const { moved, samples } = drag
    drag = null
    root.classList.remove('tmh-dragging')
    if (moved) {
      if (reducedMotion.matches) return savePosition()
      // A pause before letting go means no throw: the spring just settles on the spot.
      const still = samples.length && e.timeStamp - samples[samples.length - 1].t > 60
      const v = still ? { vx: 0, vy: 0 } : releaseVelocity(samples)
      if (Math.hypot(v.vx, v.vy) >= FLING_SPEED) {
        target = null
        body.vx = v.vx
        body.vy = v.vy
      }
      startMotion()
    } else if (e.type === 'pointerup' && root.contains(/** @type {Node} */ (e.target))) {
      if (collapsed) void setCollapsed(false)
      else poke()
    }
  }
  // Releases are watched on the window, not on the mascot: pointer capture has been seen to
  // fail with a real mouse released outside her, which left her stuck to the cursor until it
  // came back over her. Capture phase, so nothing on the page can stop it first.
  addEventListener('pointerup', endDrag, { capture: true, signal })
  addEventListener('pointercancel', endDrag, { capture: true, signal })
  // Capture can also end without a pointerup at all; after a real pointerup `drag` is already
  // cleared, so this is a no-op then.
  root.addEventListener('lostpointercapture', endDrag, { signal })
  root.addEventListener('dragstart', (e) => e.preventDefault(), { signal })
  addEventListener('blur', (e) => drag && endDrag(e), { signal })

  hide.addEventListener('click', () => void setCollapsed(true), { signal })
  // Keyboard: the button expands (pointer clicks are handled by the drag logic above).
  mini.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      void setCollapsed(false)
    },
    { signal },
  )

  // ---- Show ----
  render()
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.toggle('tmh-away', hidden)))

  return {
    element: root,
    character,
    /** Spring her over to (x, y): her top-left corner, in viewport px, kept on screen. */
    moveTo(x, y) {
      if (drag) return
      if (!motionFrame) Object.assign(body, { x: root.offsetLeft, y: root.offsetTop, vx: 0, vy: 0 })
      const { maxX, maxY } = bounds()
      target = { x: Math.min(Math.max(x, 0), maxX), y: Math.min(Math.max(y, 0), maxY) }
      if (reducedMotion.matches) {
        Object.assign(body, { ...target, vx: 0, vy: 0 })
        place()
        savePosition()
      } else {
        startMotion()
      }
    },
    /** Collapse to the button or expand back, with the same morph as the buttons. */
    setCollapsed,
    /** Fade out (and stop catching the pointer) or back in. */
    setHidden(next) {
      hidden = next
      if (next) calmDown()
      root.classList.toggle('tmh-away', next)
      render()
    },
    /** Drive her crazy for `duration` ms: she runs around the screen, then glides to a stop. */
    crazy,
    /** End a crazy run early. */
    calmDown,
    destroy() {
      ac.abort()
      timers.forEach(clearTimeout)
      cancelAnimationFrame(motionFrame)
      cancelAnimationFrame(lookFrame)
      root.remove()
    },
  }
}
