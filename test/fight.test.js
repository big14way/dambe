import test from 'node:test'
import assert from 'node:assert/strict'
import { newBout, update, moveHand, press, release, aimOf, covers, ZONES, REACH, STYLES, LADDER } from '../src/fight.js'
const awaitLadder = { LADDER }

const idle = { ...STYLES.steady, rest: 1e9, guardSkill: 0, counter: 0, reflex: 0, punish: 0 }
function started(style = idle) {
  const b = newBout(style, 3)
  b.dist = 1.1
  run(b, 1.7) // the "ready" pause
  assert.equal(b.phase, 'fight')
  b.dist = 1.1
  b.them.move = 0
  return b
}
function run(b, secs, each) {
  const out = []
  for (let t = 0; t < secs; t += 1 / 120) {
    update(b, 1 / 120)
    b.dist = b.phase === 'fight' ? b.dist : b.dist
    out.push(...b.events)
    if (each) each(b)
  }
  return out
}
const theyThrow = (b, target, wind = 0.5) => (b.them.punch = { target, heavy: false, stage: 'wind', t: 0, wind, go: 0.16, feint: false })
const hold = (b) => (b.style.range = b.dist) // keep the opponent where it is

test('the open hand points the fist: high is the head, low the body, far right round the side', () => {
  assert.equal(aimOf(0, 0.3), 'head')
  assert.equal(aimOf(0.1, -0.5), 'body')
  assert.equal(aimOf(0.7, 0.2), 'hook')
  assert.equal(aimOf(-0.7, 0.2), 'head')
  assert.ok(covers(ZONES.head, 'head') && !covers(ZONES.body, 'head'))
})

test('a punch to an uncovered head lands', () => {
  const b = started(); hold(b)
  moveHand(b, 0, -0.5); run(b, 0.3)
  theyThrow(b, 'head')
  const ev = run(b, 0.8)
  const hit = ev.find((e) => e.kind === 'hit')
  assert.ok(hit && hit.who === 'them' && hit.target === 'head')
  assert.ok(Math.abs(b.you.footing - (1 - 0.14)) < 1e-9)
})

test('the open hand in the line of the punch turns it aside, and a counter then lands harder', () => {
  const b = started(); hold(b)
  moveHand(b, ZONES.head.x, ZONES.head.y); run(b, 0.3)
  theyThrow(b, 'head')
  const ev = run(b, 0.7)
  assert.ok(ev.find((e) => e.kind === 'parry' && e.who === 'you'))
  assert.equal(b.you.footing, 1)
  assert.ok(b.them.open > 0)
  press(b); release(b)
  const ev2 = run(b, 0.3)
  const hit = ev2.find((e) => e.kind === 'hit' && e.who === 'you')
  assert.ok(hit && hit.counter, 'counter lands')
  assert.ok(Math.abs(b.them.footing - (1 - 0.14 * 1.6)) < 1e-9)
})

test('a punch thrown at a part the other fighter guards is blocked and leaves the thrower open', () => {
  const b = started(); hold(b)
  b.them.guard = 'head'
  moveHand(b, 0, 0.3); run(b, 0.2)
  press(b); release(b)
  const ev = run(b, 0.3)
  assert.ok(ev.find((e) => e.kind === 'parry' && e.who === 'them'))
  assert.equal(b.them.footing, 1)
  assert.ok(b.you.open > 0)
})

test('out of reach, a punch misses', () => {
  const b = started(); hold(b)
  b.dist = REACH + 0.3; b.style.range = b.dist
  moveHand(b, 0, -0.5); run(b, 0.2)
  press(b); release(b)
  const ev = run(b, 0.3)
  assert.ok(ev.find((e) => e.kind === 'miss' && e.who === 'you'))
})

test('a held button throws a heavy punch that hurts more and costs more breath', () => {
  const b = started(); hold(b)
  b.them.guard = 'hook'
  moveHand(b, 0, 0.3); run(b, 0.2)
  press(b); run(b, 0.5); release(b)
  assert.ok(b.you.punch.heavy)
  assert.ok(Math.abs(b.you.breath - 0.72) < 0.02)
  run(b, 0.5)
  assert.ok(Math.abs(b.them.footing - (1 - 0.14 * 1.7)) < 1e-9)
})

test('out of breath, the fist will not go, and the swing leaves you open', () => {
  const b = started(); hold(b)
  b.you.breath = 0.05
  press(b); release(b)
  assert.equal(b.you.punch, null)
  assert.ok(b.you.open > 0)
})

test('a punch thrown short of breath lands softer', () => {
  const hurtWith = (breath) => {
    const b = started(); hold(b)
    b.them.guard = 'hook'
    moveHand(b, 0, 0.3); run(b, 0.2)
    b.you.breath = breath
    press(b); release(b)
    run(b, 0.4)
    return 1 - b.them.footing
  }
  assert.ok(Math.abs(hurtWith(1) - 0.14) < 1e-9)
  assert.ok(hurtWith(0.2) < 0.14 * 0.8)
})

test('covering up, he turns aside punches to the head but not to the body', () => {
  const b = started(); hold(b)
  b.them.guard = 'hook'
  b.them.cover = 5
  moveHand(b, 0, 0.3); run(b, 0.2)
  b.them.cover = 5
  press(b); release(b)
  assert.ok(run(b, 0.3).find((e) => e.kind === 'parry' && e.who === 'them'))
  run(b, 1)
  b.them.cover = 5
  b.them.punch = null
  moveHand(b, ZONES.body.x, ZONES.body.y); run(b, 0.3)
  b.them.cover = 5
  press(b); release(b)
  assert.ok(run(b, 0.3).find((e) => e.kind === 'hit' && e.who === 'you' && e.target === 'body'))
  assert.equal(b.them.cover, 0, 'a blow to the body breaks the cover')
})

test('punch after punch makes a guarding man cover up', () => {
  let covered = 0
  for (let seed = 1; seed <= 20; seed++) {
    const b = newBout({ ...idle, guardSkill: 1 }, seed)
    run(b, 1.7)
    b.dist = 1.1
    b.them.rest = 1e9 // he does not throw first
    hold(b)
    const ev = []
    for (let k = 0; k < 4; k++) {
      press(b); release(b)
      ev.push(...b.events)
      ev.push(...run(b, 0.6))
    }
    if (ev.some((e) => e.kind === 'cover')) covered++
  }
  assert.ok(covered >= 17, `covered in ${covered} of 20`)
})

test('a light punch late in his draw does not stop his punch; a heavy one does', () => {
  const late = (heavy) => {
    const b = started(); hold(b)
    b.them.guard = 'hook'
    moveHand(b, 0, 0.3); run(b, 0.2)
    theyThrow(b, 'body', 3)
    run(b, 1.5) // well into his draw
    press(b)
    if (heavy) run(b, 0.45)
    release(b)
    run(b, heavy ? 0.6 : 0.35)
    return b.them.punch
  }
  assert.ok(late(false), 'still coming')
  assert.equal(late(true), null)
})

test('a fighter who loses all footing goes down and loses the round; two rounds win the bout', () => {
  const b = started(); hold(b)
  b.them.guard = 'hook'
  moveHand(b, 0, 0.3)
  let rounds = 0
  for (let i = 0; i < 400 && b.phase !== 'over'; i++) {
    if (b.phase === 'fight') { b.dist = 1.1; b.them.footing = Math.min(b.them.footing, 0.1); b.you.breath = 1; press(b); release(b) }
    rounds += run(b, 0.25).filter((e) => e.kind === 'round').length
  }
  assert.equal(b.phase, 'over')
  assert.equal(b.winner, 'you')
  assert.equal(rounds, 2)
  assert.equal(b.you.rounds, 2)
})

test('when the clock runs out the round goes to the one with more footing', () => {
  const b = started(); hold(b)
  b.clock = 0.05
  b.you.footing = 0.4; b.them.footing = 0.6
  b.you.sinceHit = b.them.sinceHit = 0
  const ev = run(b, 0.1)
  assert.ok(ev.find((e) => e.kind === 'round' && e.winner === 'them' && e.how === 'time'))
})

test('the steady opponent throws, guards and wins rounds against a player who does nothing', () => {
  const b = newBout(STYLES.steady, 11)
  moveHand(b, 0.8, -0.9) // hand off to the side, covering nothing
  const ev = run(b, 120)
  assert.ok(ev.filter((e) => e.kind === 'throw' && e.who === 'them').length > 10)
  assert.equal(b.winner, 'them')
})

test('every man on the ladder fights, and the champion beats a player who stands still faster than the first man does', () => {
  const { LADDER } = awaitLadder
  for (const m of LADDER) assert.ok(STYLES[m.style], m.name)
  const timeToWin = (style) => {
    const b = newBout(STYLES[style], 5)
    moveHand(b, 0.8, -0.9)
    let t = 0
    while (b.phase !== 'over' && t < 600) { update(b, 1 / 60); t += 1 / 60 }
    assert.equal(b.winner, 'them', style)
    return t
  }
  assert.ok(timeToWin('champion') < timeToWin('steady'))
})
