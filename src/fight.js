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
const COUNTER = 1.6
const HEAVY = 1.7

const PLAYER_PUNCH = {
  head: { wind: 0.1, go: 0.13 },
  hook: { wind: 0.14, go: 0.2 },
  body: { wind: 0.1, go: 0.14 },
}
const BACK = 0.3 // drawing the fist back after a punch
const HEAVY_HOLD = 0.4 // seconds the button is held for a heavy punch
const COST = 0.16
const HEAVY_COST = 0.28
const BREATH_BACK = 0.3 // per second
const FOOTING_BACK = 0.025 // per second, once a fighter has not been hit for a while
const CALM = 2
const FRESH = 0.5 // breath needed for a punch at full strength
const TIRED = 0.5 // strength of a punch thrown with no breath to spare
const WINDED_OPEN = 0.4 // seconds you are open after swinging with no breath
const FLURRY = 2 // punches piling up faster than they fade make him cover up
const FLURRY_FADE = 0.8 // per second
const COVER = 0.9 // seconds he keeps his head tucked behind his hand
// Slipping: lean your head out of the line of a punch as it comes. A fresh lean lets a head punch go past, and a
// hook too if you lean away from it (it comes round your left, so lean right); lean into a hook and it lands
// harder. A lean held too long is stale: he has seen where your head went. Each new lean costs a little breath.
export const SLIP = 0.6 // how far over the head must be
export const SLIP_FRESH = 0.55 // seconds a lean stays quick enough to slip a punch
const LEAN_SPEED = 6 // per second, from the middle to fully over in a sixth of a second
const LEAN_COST = 0.06
const INTO_HOOK = 1.25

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

export function covers(hand, zone, reach = PARRY) {
  const z = ZONES[zone]
  return Math.hypot(hand.x - z.x, hand.y - z.y) <= reach
}

// Charms (laya). A dambe fighter goes in wearing them; here each is won by beating a man, and the player
// picks one before a bout. Every charm gives something and takes something.
const PLAIN = { openBonus: 0, handSpeed: 1, bodyHurt: 1, bodyWind: 1, cost: 1, breathBack: 1, heavy: HEAVY, heavyWind: 2.2, heavyCost: HEAVY_COST, parry: PARRY, power: 1 }
export const CHARMS = {
  hawk: { name: "Hawk's charm", from: 'Sani', gives: 'He stays open longer after you turn his punch aside', takes: 'your open hand moves a little slower', mods: { openBonus: 0.04, handSpeed: 0.8 } },
  iron: { name: 'Iron charm', from: 'Bala', gives: 'Body blows take less footing and less breath', takes: 'every punch you throw costs more breath', mods: { bodyHurt: 0.6, bodyWind: 0.4, cost: 1.3 } },
  wind: { name: 'Wind charm', from: 'Audu', gives: 'Your breath comes back half as fast again', takes: 'heavy punches land softer', mods: { breathBack: 1.5, heavy: 1.45 } },
  bull: { name: "Bull's charm", from: 'Tanko', gives: 'Heavy punches land harder and come quicker', takes: 'each one costs far more breath', mods: { heavy: 2.2, heavyWind: 1.6, heavyCost: 0.4 } },
  shield: { name: 'Shield charm', from: 'Garba', gives: 'Your open hand turns punches aside from further off', takes: 'your fist lands softer', mods: { parry: PARRY + 0.12, power: 0.95 } },
}
export const charmMods = (charm) => ({ ...PLAIN, ...(CHARMS[charm]?.mods ?? {}) })

function fighter() {
  return { footing: 1, breath: 1, punch: null, open: 0, sinceHit: 9, down: false, rounds: 0, landed: 0, taken: 0, flurry: 0, cover: 0 }
}

// A style is how one opponent fights. All times are in seconds.
// wind: how long he draws the fist back (his warning). react: how long he takes to follow your aim with his guard.
// guardSkill: how often he does. read: how often he aims at what your hand leaves open. rest: time between punches.
// recover: how long he stays open after his punch is turned aside. power: how hard his punches land.
export const STYLES = {
  steady: { wind: 0.75, react: 0.6, guardSkill: 0.5, reflex: 0.15, read: 0.25, punish: 0.2, feint: 0, combo: 0, rest: 1.7, body: 0.3, hook: 0.1, range: 1.15, counter: 0.25, recover: 0.85, power: 1 },
  body: { wind: 0.6, react: 0.55, guardSkill: 0.55, reflex: 0.25, read: 0.35, punish: 0.35, feint: 0, combo: 0.15, rest: 1.3, body: 0.6, hook: 0.1, range: 1.1, counter: 0.35, recover: 0.75, power: 1.1 },
  rush: { wind: 0.46, react: 0.7, guardSkill: 0.35, reflex: 0.15, read: 0.3, punish: 0.4, feint: 0, combo: 0.35, rest: 0.75, body: 0.3, hook: 0.2, range: 1.0, counter: 0.35, recover: 0.7, power: 0.95 },
  wall: { wind: 0.5, react: 0.35, guardSkill: 0.8, reflex: 0.45, read: 0.4, punish: 0.35, feint: 0, combo: 0.1, rest: 2.0, body: 0.3, hook: 0.2, range: 1.2, counter: 0.7, recover: 0.66, power: 1.2 },
  trick: { wind: 0.48, react: 0.5, guardSkill: 0.6, reflex: 0.35, read: 0.5, punish: 0.5, feint: 0.4, combo: 0.3, rest: 1.0, body: 0.3, hook: 0.3, range: 1.15, counter: 0.5, recover: 0.66, power: 1.1 },
  champion: { wind: 0.4, react: 0.32, guardSkill: 0.75, reflex: 0.42, read: 0.6, punish: 0.5, feint: 0.25, combo: 0.4, rest: 0.95, body: 0.35, hook: 0.25, range: 1.12, counter: 0.75, recover: 0.56, power: 1.25 },
}

// The men you meet, in order. Names are common Hausa names; the men are made up.
export const LADDER = [
  { name: 'Sani', note: 'steady, and slow to draw back', style: 'steady', skin: '#5e3c27', cloth: ['#ece3cf', '#1f3a7a', '#a8322a'] },
  { name: 'Bala', note: 'goes for the body', style: 'body', skin: '#4f321f', cloth: ['#d9c7a0', '#6b3b1f', '#2b2b2b'] },
  { name: 'Audu', note: 'throws often, guards little', style: 'rush', skin: '#6a442c', cloth: ['#f0ece2', '#3d6b3a', '#c9a227'] },
  { name: 'Tanko', note: 'draws back and does not always throw', style: 'trick', skin: '#5a3922', cloth: ['#b23a2a', '#f1ece0', '#203a78'] },
  { name: 'Garba', note: 'waits behind his hand, then answers', style: 'wall', skin: '#47301f', cloth: ['#1e2a4f', '#e8e0cc', '#7a2f2a'] },
  { name: 'Danjuma', note: 'the champion of the ground', style: 'champion', skin: '#3f2a1b', cloth: ['#f3efe6', '#c98a2b', '#1b1410'] },
]

export function newBout(style, seed = 7, charm = null) {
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
    charm: CHARMS[charm] ? charm : null,
    you: { ...fighter(), hand: { x: 0, y: 0.25 }, want: { x: 0, y: 0.25 }, hold: 0, holding: false, move: 0, lean: 0, leanWant: 0, leanSide: 0, leanT: 9, mods: charmMods(charm) },
    them: { ...fighter(), guard: 'head', guardNext: null, guardAt: 0, rest: 1.2, move: 0, think: 0, aimSeen: 'head', aimSince: 0, combo: 0 },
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
  const cost = heavy ? y.mods.heavyCost : COST * y.mods.cost
  if (y.breath < cost) {
    // a swing on empty lungs: the arm sags and he may step in
    y.open = Math.max(y.open, WINDED_OPEN)
    b.them.answer = b.rand() < b.style.counter
    b.events.push({ kind: 'winded', who: 'you' })
    return
  }
  const tired = Math.min(1, y.breath / FRESH) // a punch thrown short of breath lands softer
  y.breath -= cost
  const target = aimOf(y.hand.x, y.hand.y)
  const p = PLAYER_PUNCH[target]
  y.punch = { target, heavy, stage: 'wind', t: 0, wind: p.wind * (heavy ? y.mods.heavyWind : 1), go: p.go, feint: false, strength: TIRED + (1 - TIRED) * tired }
  // the other man may see it coming and get his hand there: likelier for a slow heavy punch
  if (b.them.open <= 0 && !b.them.punch && b.rand() < b.style.reflex * (heavy ? 1.6 : 1)) {
    b.them.guardNext = target
    b.them.guardAt = b.t + 0.06
  }
  b.events.push({ kind: 'throw', who: 'you', target, heavy })
  // punch after punch: he tucks his head behind his hand and waits for one to be turned aside; the body is left
  y.flurry += 1
  const t = b.them
  if (y.flurry >= FLURRY && t.cover <= 0 && !t.punch && t.open <= 0 && b.rand() < Math.min(0.95, b.style.guardSkill + 0.25)) {
    t.cover = COVER
    t.guardNext = null
    b.events.push({ kind: 'cover', who: 'them' })
  }
}
export function step(b, dir) {
  b.you.move = Math.max(-1, Math.min(1, dir))
}
// lean the head: -1 to the left, 1 to the right, 0 upright
export function lean(b, dir) {
  b.you.leanWant = Math.max(-1, Math.min(1, dir))
}
// whether his punch goes past your head
export function slips(you, target) {
  if (Math.abs(you.lean) < SLIP || you.leanT > SLIP_FRESH) return false
  return target === 'head' || (target === 'hook' && you.lean > 0)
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
  const most = 7 * dt * you.mods.handSpeed
  if (d > most) {
    you.hand.x += (dx / d) * most
    you.hand.y += (dy / d) * most
  } else {
    you.hand.x = you.want.x
    you.hand.y = you.want.y
  }
  if (you.holding) you.hold += dt
  // the head goes over at a head's speed; a new lean starts its clock and takes its breath
  const dl = you.leanWant - you.lean
  you.lean += Math.abs(dl) > LEAN_SPEED * dt ? Math.sign(dl) * LEAN_SPEED * dt : dl
  const side = Math.abs(you.lean) >= 0.25 ? Math.sign(you.lean) : 0
  if (side && side !== you.leanSide) {
    you.leanT = 0
    if (b.phase === 'fight') you.breath = Math.max(0, you.breath - LEAN_COST)
  } else you.leanT += dt
  you.leanSide = side

  if (b.phase === 'ready' || b.phase === 'down') {
    b.phaseT -= dt
    if (b.phaseT <= 0) nextPhase(b)
    return b
  }
  if (b.phase === 'over') return b

  b.clock -= dt
  you.flurry = Math.max(0, you.flurry - FLURRY_FADE * dt)
  them.cover = Math.max(0, them.cover - dt)
  for (const f of [you, them]) {
    f.open = Math.max(0, f.open - dt)
    f.sinceHit += dt
    f.breath = Math.min(1, f.breath + BREATH_BACK * (f === you ? you.mods.breathBack : 1) * dt)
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
  } else if (p.stage === 'back' && p.t >= BACK * (p.heavy ? 1.6 : 1) * (a.combo ? 0.5 : 1)) {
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
  if (who === 'them' && d.open <= 0 && slips(d, p.target)) {
    a.open = b.style.recover + b.you.mods.openBonus // he has thrown into the air, open as after a punch turned aside
    b.events.push({ kind: 'slip', who: 'you', target: p.target })
    return
  }
  let parried
  if (who === 'them') parried = d.open <= 0 && covers(b.you.hand, p.target, b.you.mods.parry)
  else parried = d.open <= 0 && (d.cover > 0 ? p.target !== 'body' : d.guard === p.target)
  if (parried) {
    // the one whose punch was turned aside is open for a moment; the other may answer into it
    a.open = who === 'them' ? b.style.recover + b.you.mods.openBonus : 0.5
    if (who === 'you') {
      // out of a cover he answers more often, and drops the cover to do it
      const t = b.them
      if (t.cover > 0 && !t.punch && b.rand() < Math.max(0.6, b.style.counter)) {
        // straight out of the cover, into the opening
        t.cover = 0
        t.punch = { target: 'head', heavy: false, stage: 'wind', t: 0, wind: 0.16, go: 0.14, feint: false }
        t.rest = b.style.rest * (0.7 + b.rand() * 0.6)
        b.events.push({ kind: 'throw', who: 'them', target: 'head' })
      } else t.answer = b.rand() < Math.min(0.9, b.style.counter + (b.you.flurry >= FLURRY ? 0.3 : 0)) // a wild man is easier to catch
    }
    b.events.push({ kind: 'parry', who: other, target: p.target })
    return
  }
  const counter = d.open > 0
  const m = b.you.mods
  let hurt = HURT[p.target] * (counter ? COUNTER : 1)
  if (who === 'you') hurt *= (p.heavy ? m.heavy : 1) * m.power * p.strength
  else hurt *= (p.heavy ? HEAVY : 1) * b.style.power * (p.target === 'body' ? m.bodyHurt : 1) * (p.target === 'hook' && d.lean <= -SLIP ? INTO_HOOK : 1)
  d.footing -= hurt
  d.sinceHit = 0
  d.open = 0
  d.cover = 0
  if (p.target === 'body') d.breath = Math.max(0, d.breath - BODY_WIND * (who === 'them' ? m.bodyWind : 1))
  a.landed++
  d.taken++
  // a punch on the way in is knocked off by a counter or a heavy blow; a light one only stops it as it starts
  if (d.punch && d.punch.stage === 'wind' && (counter || p.heavy || d.punch.t < d.punch.wind * 0.35)) d.punch = null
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
  for (const f of [b.you, b.them]) Object.assign(f, { footing: 1, breath: 1, punch: null, open: 0, sinceHit: 9, down: false, flurry: 0, cover: 0 })
  b.them.rest = 1.2
  b.them.combo = 0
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
  if (them.punch || them.open > 0 || them.cover > 0) return
  them.rest -= dt
  const counterNow = you.open > 0 && them.answer
  them.answer = false
  // a hand that has left the head to aim low or wide leaves the head open, and he sees it
  const punishNow = !covers(you.hand, 'head') && them.rest < s.rest * 0.6 && rand() < s.punish * dt * 4
  const comboNow = !!them.combo
  if (them.rest > 0 && !counterNow && !punishNow && !comboNow) return
  if (b.dist > REACH + 0.05) return
  if (punishNow && !counterNow && !comboNow) {
    them.punch = { target: 'head', heavy: false, stage: 'wind', t: 0, wind: s.wind * 0.75, go: 0.16, feint: false }
    them.rest = s.rest * (0.7 + rand() * 0.6)
    b.events.push({ kind: 'throw', who: 'them', target: 'head' })
    return
  }
  let target
  const open = ['head', 'hook', 'body'].filter((z) => !covers(you.hand, z))
  if (open.length && rand() < s.read) target = open[Math.floor(rand() * open.length)]
  else {
    const r = rand()
    target = r < s.body ? 'body' : r < s.body + s.hook ? 'hook' : 'head'
  }
  if (comboNow) {
    // the second punch of two comes quick, somewhere the first did not go
    const others = ['head', 'hook', 'body'].filter((z) => z !== them.combo.after)
    target = others[Math.floor(rand() * others.length)]
  }
  const wind = counterNow ? 0.3 : comboNow ? 0.3 : s.wind * (0.85 + rand() * 0.3) * (target === 'hook' ? 1.15 : 1)
  them.punch = { target, heavy: false, stage: 'wind', t: 0, wind, go: target === 'hook' ? 0.2 : 0.16, feint: !comboNow && rand() < s.feint }
  them.combo = !comboNow && !them.punch.feint && rand() < s.combo ? { after: target, armed: false } : 0
  them.rest = s.rest * (0.7 + rand() * 0.6)
  b.events.push({ kind: 'throw', who: 'them', target })
}
