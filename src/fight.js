// The bout itself, with no drawing: two fighters, one open hand and one bound fist each.
// The player's open hand follows the mouse. It guards whatever it covers, and the
// bound fist strikes at the part of the other fighter the open hand points at.
//
// Places on the player's screen are in a square from -1 to 1 (x to the right, y up).

export const REACH = 1.35 // metres: a punch only lands inside this distance
export const NEAR = 0.95
export const FAR = 2.7
export const ROUND_TIME = 75
export const ROUNDS_TO_WIN = 2

// Where each punch arrives, seen from the fighter it is aimed at.
export const ZONES = {
  head: { x: 0.0, y: 0.28 },
  hook: { x: -0.58, y: 0.22 }, // round the side of the head, from the other fighter's bound right fist
  body: { x: 0.04, y: -0.4 },
}
export const PARRY = 0.3 // how near the open hand has to be to the line of a punch

// Footing lost to each kind of punch.
const HURT = { head: 0.14, hook: 0.17, body: 0.1 }
const BODY_WIND = 0.25 // breath a body punch takes from the one it lands on
const COUNTER = 2
const HEAVY = 1.7

const PLAYER_PUNCH = {
  head: { wind: 0.1, go: 0.13 },
  hook: { wind: 0.14, go: 0.2 },
  body: { wind: 0.1, go: 0.14 },
}
const BACK = 0.3 // drawing the fist back after a punch
const HEAVY_HOLD = 0.4 // seconds the button is held for a heavy punch
const COST = 0.14
const HEAVY_COST = 0.28
const BREATH_BACK = 0.3 // per second
const FOOTING_BACK = 0.025 // per second, once a fighter has not been hit for a while
const CALM = 2

export function rng(seed = 1) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

// The part of the other fighter a hand at (x, y) points at.
// Far to the right, the fist goes round the side of the head: the hand has left the middle to point there.
export function aimOf(x, y) {
  if (y < -0.08) return 'body'
  if (x > 0.42) return 'hook'
  return 'head'
}

export function covers(hand, zone) {
  const z = ZONES[zone]
  return Math.hypot(hand.x - z.x, hand.y - z.y) <= PARRY
}

function fighter() {
  return { footing: 1, breath: 1, punch: null, open: 0, sinceHit: 9, down: false, rounds: 0, landed: 0, taken: 0 }
}

// A style is how one opponent fights. All times are in seconds.
// wind: how long he draws the fist back (his warning). react: how long he takes to follow your aim with his guard.
// guardSkill: how often he does. read: how often he aims at what your hand leaves open. rest: time between punches.
export const STYLES = {
  steady: { wind: 0.72, react: 0.6, guardSkill: 0.5, read: 0.25, feint: 0, rest: 1.7, body: 0.3, hook: 0.1, range: 1.15, counter: 0.25 },
  body: { wind: 0.62, react: 0.55, guardSkill: 0.55, read: 0.35, feint: 0, rest: 1.4, body: 0.6, hook: 0.1, range: 1.1, counter: 0.3 },
  rush: { wind: 0.52, react: 0.7, guardSkill: 0.35, read: 0.3, feint: 0, rest: 0.75, body: 0.3, hook: 0.2, range: 1.0, counter: 0.2 },
  wall: { wind: 0.55, react: 0.35, guardSkill: 0.8, read: 0.4, feint: 0, rest: 2.3, body: 0.3, hook: 0.2, range: 1.2, counter: 0.9 },
  trick: { wind: 0.55, react: 0.5, guardSkill: 0.6, read: 0.45, feint: 0.35, rest: 1.1, body: 0.3, hook: 0.3, range: 1.15, counter: 0.4 },
  champion: { wind: 0.46, react: 0.32, guardSkill: 0.75, read: 0.55, feint: 0.2, rest: 1.0, body: 0.35, hook: 0.25, range: 1.12, counter: 0.7 },
}

// The men you meet, in order. Names are common Hausa names; the men are made up.
export const LADDER = [
  { name: 'Sani', note: 'steady, and slow to draw back', style: 'steady', skin: '#5e3c27', cloth: ['#ece3cf', '#1f3a7a', '#a8322a'] },
  { name: 'Bala', note: 'goes for the body', style: 'body', skin: '#4f321f', cloth: ['#d9c7a0', '#6b3b1f', '#2b2b2b'] },
  { name: 'Audu', note: 'throws often, guards little', style: 'rush', skin: '#6a442c', cloth: ['#f0ece2', '#3d6b3a', '#c9a227'] },
  { name: 'Garba', note: 'waits behind his hand, then answers', style: 'wall', skin: '#47301f', cloth: ['#1e2a4f', '#e8e0cc', '#7a2f2a'] },
  { name: 'Tanko', note: 'draws back and does not always throw', style: 'trick', skin: '#5a3922', cloth: ['#b23a2a', '#f1ece0', '#203a78'] },
  { name: 'Danjuma', note: 'the champion of the ground', style: 'champion', skin: '#3f2a1b', cloth: ['#f3efe6', '#c98a2b', '#1b1410'] },
]

export function newBout(style, seed = 7) {
  return {
    style,
    rand: rng(seed),
    t: 0,
    clock: ROUND_TIME,
    round: 1,
    dist: 2.2,
    phase: 'ready', // ready, fight, down, over
    phaseT: 1.6,
    winner: null, // 'you' or 'them' once the bout is over
    you: { ...fighter(), hand: { x: 0, y: 0.25 }, want: { x: 0, y: 0.25 }, hold: 0, holding: false, move: 0 },
    them: { ...fighter(), guard: 'head', guardNext: null, guardAt: 0, rest: 1.2, move: 0, think: 0, aimSeen: 'head', aimSince: 0 },
    events: [], // what happened this step, for the picture and the sound
  }
}

// ---------- what the player does ----------

export function moveHand(b, x, y) {
  b.you.want.x = Math.max(-1, Math.min(1, x))
  b.you.want.y = Math.max(-1, Math.min(1, y))
}
export function press(b) {
  if (b.phase !== 'fight' || b.you.punch) return
  b.you.holding = true
  b.you.hold = 0
}
export function release(b) {
  const y = b.you
  if (!y.holding) return
  y.holding = false
  if (b.phase !== 'fight' || y.punch) return
  const heavy = y.hold >= HEAVY_HOLD
  const cost = heavy ? HEAVY_COST : COST
  if (y.breath < cost) {
    b.events.push({ kind: 'winded', who: 'you' })
    return
  }
  y.breath -= cost
  const target = aimOf(y.hand.x, y.hand.y)
  const p = PLAYER_PUNCH[target]
  y.punch = { target, heavy, stage: 'wind', t: 0, wind: p.wind * (heavy ? 2.2 : 1), go: p.go, feint: false }
  b.events.push({ kind: 'throw', who: 'you', target, heavy })
}
export function step(b, dir) {
  b.you.move = Math.max(-1, Math.min(1, dir))
}

// ---------- the clock ----------

export function update(b, dt) {
  b.events.length = 0
  b.t += dt
  const { you, them } = b

  // the open hand follows the mouse, but not faster than a hand can move
  const dx = you.want.x - you.hand.x
  const dy = you.want.y - you.hand.y
  const d = Math.hypot(dx, dy)
  const most = 7 * dt
  if (d > most) {
    you.hand.x += (dx / d) * most
    you.hand.y += (dy / d) * most
  } else {
    you.hand.x = you.want.x
    you.hand.y = you.want.y
  }
  if (you.holding) you.hold += dt

  if (b.phase === 'ready' || b.phase === 'down') {
    b.phaseT -= dt
    if (b.phaseT <= 0) nextPhase(b)
    return b
  }
  if (b.phase === 'over') return b

  b.clock -= dt
  for (const f of [you, them]) {
    f.open = Math.max(0, f.open - dt)
    f.sinceHit += dt
    f.breath = Math.min(1, f.breath + BREATH_BACK * dt)
    if (f.sinceHit > CALM) f.footing = Math.min(1, f.footing + FOOTING_BACK * dt)
  }

  // distance: both fighters step
  // forward is +1 for both; each step forward closes the gap
  b.dist -= (you.move * 1.4 + them.move * 1.1) * dt
  b.dist = Math.max(NEAR, Math.min(FAR, b.dist))

  think(b, dt)
  punches(b, dt, you, them, 'you')
  punches(b, dt, them, you, 'them')

  if (b.phase === 'fight' && b.clock <= 0) {
    b.clock = 0
    endRound(b, you.footing >= them.footing ? 'you' : 'them', 'time')
  }
  return b
}

function punches(b, dt, a, d, who) {
  const p = a.punch
  if (!p) return
  p.t += dt
  if (p.stage === 'wind' && p.t >= p.wind) {
    if (p.feint) {
      a.punch = null
      b.events.push({ kind: 'feint', who })
      return
    }
    p.stage = 'go'
    p.t = 0
  } else if (p.stage === 'go' && p.t >= p.go) {
    p.stage = 'back'
    p.t = 0
    land(b, a, d, who, p)
  } else if (p.stage === 'back' && p.t >= BACK * (p.heavy ? 1.6 : 1)) {
    a.punch = null
  }
}

function land(b, a, d, who, p) {
  const other = who === 'you' ? 'them' : 'you'
  if (b.phase !== 'fight') return
  if (b.dist > REACH) {
    a.open = 0.35
    b.events.push({ kind: 'miss', who, target: p.target })
    return
  }
  let parried
  if (who === 'them') parried = d.open <= 0 && covers(b.you.hand, p.target)
  else parried = d.open <= 0 && d.guard === p.target
  if (parried) {
    a.open = who === 'them' ? 0.6 : 0.45
    b.events.push({ kind: 'parry', who: other, target: p.target })
    return
  }
  const counter = d.open > 0
  let hurt = HURT[p.target] * (counter ? COUNTER : 1) * (p.heavy ? HEAVY : 1)
  d.footing -= hurt
  d.sinceHit = 0
  d.open = 0
  if (p.target === 'body') d.breath = Math.max(0, d.breath - BODY_WIND)
  a.landed++
  d.taken++
  if (d.punch && d.punch.stage === 'wind') d.punch = null // a punch on the way in is knocked off
  b.events.push({ kind: 'hit', who, target: p.target, counter, heavy: p.heavy, hurt })
  if (d.footing <= 0) {
    d.footing = 0
    endRound(b, who, 'down')
  }
}

function endRound(b, winner, how) {
  const w = b[winner]
  w.rounds++
  const loser = winner === 'you' ? b.them : b.you
  if (how === 'down') loser.down = true
  b.events.push({ kind: 'round', winner, how, round: b.round })
  b.phase = 'down'
  b.phaseT = 3
  if (w.rounds >= ROUNDS_TO_WIN) b.winner = winner
}

function nextPhase(b) {
  if (b.phase === 'ready') {
    b.phase = 'fight'
    b.events.push({ kind: 'fight', round: b.round })
    return
  }
  if (b.winner) {
    b.phase = 'over'
    b.events.push({ kind: 'over', winner: b.winner })
    return
  }
  b.round++
  b.clock = ROUND_TIME
  b.dist = 2.2
  for (const f of [b.you, b.them]) Object.assign(f, { footing: 1, breath: 1, punch: null, open: 0, sinceHit: 9, down: false })
  b.them.rest = 1.2
  b.phase = 'ready'
  b.phaseT = 1.6
}

// ---------- the other fighter ----------

function think(b, dt) {
  const { them, you, style: s, rand } = b

  // guard: it follows where the player is aiming, after a moment
  const aim = aimOf(you.hand.x, you.hand.y)
  if (aim !== them.aimSeen) {
    them.aimSeen = aim
    them.aimSince = 0
  } else them.aimSince += dt
  if (them.guard !== aim && them.aimSince >= s.react && them.guardNext !== aim) {
    them.guardNext = rand() < s.guardSkill ? aim : null
    if (them.guardNext) them.guardAt = b.t + 0.12
  }
  if (them.guardNext && b.t >= them.guardAt) {
    them.guard = them.guardNext
    them.guardNext = null
  }

  // distance
  const hurtLately = them.sinceHit < 0.8 && them.footing < 0.5
  const want = hurtLately ? 2.1 : s.range
  them.move = Math.abs(b.dist - want) < 0.08 ? 0 : b.dist > want ? 1 : -1

  // punching
  if (them.punch || them.open > 0) return
  them.rest -= dt
  const counterNow = you.open > 0 && rand() < s.counter * dt * 20
  if (them.rest > 0 && !counterNow) return
  if (b.dist > REACH + 0.05) return
  let target
  const open = ['head', 'hook', 'body'].filter((z) => !covers(you.hand, z))
  if (open.length && rand() < s.read) target = open[Math.floor(rand() * open.length)]
  else {
    const r = rand()
    target = r < s.body ? 'body' : r < s.body + s.hook ? 'hook' : 'head'
  }
  const wind = counterNow ? 0.25 : s.wind * (0.85 + rand() * 0.3) * (target === 'hook' ? 1.15 : 1)
  them.punch = { target, heavy: false, stage: 'wind', t: 0, wind, go: target === 'hook' ? 0.2 : 0.16, feint: rand() < s.feint }
  them.rest = s.rest * (0.7 + rand() * 0.6)
  b.events.push({ kind: 'throw', who: 'them', target })
}
