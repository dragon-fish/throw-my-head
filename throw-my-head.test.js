import { describe, expect, it } from 'bun:test'
import {
  anchorFromRect,
  clampAnchor,
  createShakeDetector,
  jellyTransform,
  pickUnseen,
  releaseVelocity,
  springSettled,
  squashKeyframes,
  stepCrazy,
  stepGlide,
  stepSpring,
} from './throw-my-head.js'

describe('releaseVelocity', () => {
  it('uses only the most recent samples', () => {
    const v = releaseVelocity([
      { t: 0, x: 0, y: 0 },
      { t: 500, x: 0, y: 0 }, // long pause, then a quick flick
      { t: 540, x: 40, y: -20 },
      { t: 560, x: 60, y: -30 },
    ])
    expect(v.vx).toBeCloseTo(1)
    expect(v.vy).toBeCloseTo(-0.5)
  })

  it('is zero when the pointer was held still before release', () => {
    expect(releaseVelocity([{ t: 0, x: 5, y: 5 }])).toEqual({ vx: 0, vy: 0 })
  })
})

describe('stepGlide', () => {
  it('bounces back off an edge with less speed', () => {
    const g = stepGlide({ x: 95, y: 50, vx: 1, vy: 0 }, 16, 100, 100)
    expect(g.x).toBe(100)
    expect(g.hitX).toBe(1)
    expect(g.hitY).toBe(0)
    expect(g.vx).toBeLessThan(0)
    expect(Math.abs(g.vx)).toBeLessThan(1)
  })

  it('comes to rest', () => {
    let g = { x: 50, y: 50, vx: 2, vy: -1, done: false }
    let frames = 0
    while (!g.done && frames < 1000) {
      g = stepGlide(g, 16, 1000, 1000)
      frames++
    }
    expect(g.done).toBe(true)
    expect(frames).toBeLessThan(100)
  })
})

describe('createShakeDetector', () => {
  it('fires on a fast back-and-forth', () => {
    const d = createShakeDetector()
    let fired = false
    let x = 0
    for (let i = 0; i < 12 && !fired; i++) {
      x += i % 2 ? -30 : 30
      fired = d.push({ t: i * 60, x, y: 0 })
    }
    expect(fired).toBe(true)
  })

  it('ignores a long one-way drag and small jitter', () => {
    const d = createShakeDetector()
    let fired = false
    for (let i = 0; i < 40; i++) {
      fired ||= d.push({ t: i * 16, x: i * 10 + (i % 2 ? -12 : 0), y: i % 3 }) // 2px backsteps
    }
    expect(fired).toBe(false)
  })

  it('ignores slow back-and-forth', () => {
    const d = createShakeDetector()
    let fired = false
    let x = 0
    for (let i = 0; i < 12; i++) {
      x += i % 2 ? -30 : 30
      fired ||= d.push({ t: i * 400, x, y: 0 })
    }
    expect(fired).toBe(false)
  })
})

describe('stepSpring', () => {
  it('trails the target, overshoots a little, then settles on it', () => {
    let b = { x: 0, y: 0, vx: 0, vy: 0 }
    let maxX = 0
    let frames = 0
    while (!springSettled(b, 100, 0) && frames < 600) {
      b = stepSpring(b, 100, 0, 16)
      maxX = Math.max(maxX, b.x)
      frames++
      if (frames === 3) expect(b.x).toBeLessThan(60) // not glued to the pointer
    }
    expect(springSettled(b, 100, 0)).toBe(true)
    expect(maxX).toBeGreaterThan(100)
    expect(maxX).toBeLessThan(130)
  })
})

describe('jellyTransform', () => {
  it('is identity at rest', () => {
    expect(jellyTransform(0, 0)).toBe('')
  })

  it('stays bounded at high speed', () => {
    const t = jellyTransform(50, 0)
    expect(t).toContain('scale(1.220, 0.820)')
    expect(t).toContain('rotate(14.00deg)')
  })
})

describe('squashKeyframes', () => {
  it('flattens toward the wall that was hit and keeps that edge on it', () => {
    const k = squashKeyframes(-2, 0, 100, 100) // hit the left wall
    // Peak: squash capped at 0.3 along x, the left edge pulled back by 50 × 0.3 = 15px.
    expect(k[1].transform).toBe('translateX(-15.00px) scale(0.700, 1.150)')
    expect(k[3].transform).toBe(k[0].transform)
  })

  it('squashes vertically for floor and ceiling hits', () => {
    expect(squashKeyframes(0.1, 1, 100, 80)[1].transform).toMatch(/^translateY\(10\.40px\)/)
  })

  it('ignores soft touches', () => {
    expect(squashKeyframes(0.1, 0, 100, 100)).toBeNull() // below 0.15 px/ms
  })
})

describe('anchorFromRect', () => {
  it('measures from the nearest edges', () => {
    expect(anchorFromRect(900, 600, 100, 100, 1000, 800)).toEqual({
      h: 'r',
      x: 0,
      v: 'b',
      y: 100,
    })
    expect(anchorFromRect(20, 30, 100, 100, 1000, 800)).toEqual({
      h: 'l',
      x: 20,
      v: 't',
      y: 30,
    })
  })

  it('keeps a box dragged past the edge inside the viewport', () => {
    expect(anchorFromRect(-50, 900, 100, 100, 1000, 800)).toEqual({
      h: 'l',
      x: 0,
      v: 'b',
      y: 0,
    })
  })
})

describe('clampAnchor', () => {
  it('pulls a stored position back in after the viewport shrinks', () => {
    expect(clampAnchor({ h: 'l', x: 900, v: 'b', y: 700 }, 140, 140, 400, 600)).toEqual({
      h: 'l',
      x: 260,
      v: 'b',
      y: 460,
    })
  })
})

const POOL = ['a', 'b', 'c', 'd']

const draw = (n, random) => {
  let seen = []
  const picks = []
  for (let i = 0; i < n; i++) {
    const r = pickUnseen(POOL, seen, random)
    picks.push(r.pick)
    seen = r.seen
  }
  return picks
}

describe('pickUnseen', () => {
  it('shows every item once before any repeats', () => {
    for (const r of [() => 0, () => 0.99, Math.random]) {
      const picks = draw(4, r)
      expect(new Set(picks).size).toBe(4)
    }
  })

  it('starts a new round without repeating the last pick', () => {
    for (let i = 0; i < 50; i++) {
      const picks = draw(12, Math.random)
      for (let j = 1; j < picks.length; j++) expect(picks[j]).not.toBe(picks[j - 1])
      expect(new Set(picks.slice(4, 8)).size).toBe(4)
    }
  })

  it('ignores stale entries that are no longer in the pool', () => {
    const { pick, seen } = pickUnseen(POOL, ['gone', 'a', 'b', 'c'], () => 0)
    expect(pick).toBe('d')
    expect(seen).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('stepCrazy', () => {
  const run = (steps, random) => {
    let c = { x: 200, y: 150, heading: 0.3, turn: 0 }
    const out = []
    for (let i = 0; i < steps; i++) {
      c = stepCrazy(c, 16, 400, 300, random)
      out.push(c)
    }
    return out
  }

  it('keeps a constant speed and stays on screen', () => {
    for (const s of run(2000, Math.random)) {
      expect(Math.hypot(s.vx, s.vy)).toBeCloseTo(1.4)
      expect(s.x).toBeGreaterThanOrEqual(0)
      expect(s.x).toBeLessThanOrEqual(400)
      expect(s.y).toBeGreaterThanOrEqual(0)
      expect(s.y).toBeLessThanOrEqual(300)
    }
  })

  it('curves gradually between walls instead of jumping', () => {
    const steps = run(2000, Math.random)
    for (let i = 1; i < steps.length; i++) {
      if (steps[i].hitX || steps[i].hitY) continue
      const d = Math.atan2(Math.sin(steps[i].heading - steps[i - 1].heading), Math.cos(steps[i].heading - steps[i - 1].heading))
      expect(Math.abs(d)).toBeLessThanOrEqual(0.004 * 16 + 1e-9)
    }
    // …and does turn: not a straight line
    expect(steps.some((s) => Math.abs(s.turn) > 0.001)).toBe(true)
  })

  it('reflects off a wall without losing speed', () => {
    const s = stepCrazy({ x: 398, y: 150, heading: 0, turn: 0 }, 16, 400, 300, () => 0.5)
    expect(s.x).toBe(400)
    expect(s.hitX).toBeCloseTo(1.4)
    expect(s.vx).toBeCloseTo(-1.4)
  })
})
