import test from 'node:test'
import assert from 'node:assert/strict'
import { newBout, update, moveHand, lean, STYLES, SLIP_FRESH } from '../src/fight.js'

const idle = { ...STYLES.steady, rest: 1e9, guardSkill: 0, counter: 0, reflex: 0, punish: 0 }
function started() {
  const b = newBout(idle, 3)
  b.dist = 1.1
  run(b, 1.7)
  assert.equal(b.phase, 'fight')
  b.style.range = b.dist = 1.1
  moveHand(b, 0, -0.5) // the open hand low, so it turns nothing aside above the waist
  run(b, 0.3)
  return b
}
function run(b, secs) {
  const out = []
  for (let t = 0; t < secs; t += 1 / 120) {
    update(b, 1 / 120)
    out.push(...b.events)
  }
  return out
}
// he throws; you lean as his fist comes, `when` seconds before it lands
function exchange(b, target, dir, when = 0.3) {
  b.them.punch = { target, heavy: false, stage: 'wind', t: 0, wind: 0.5, go: 0.16, feint: false }
  const out = run(b, 0.66 - when)
  lean(b, dir)
  out.push(...run(b, when + 0.2))
  return out
}
const kinds = (out) => out.filter((e) => e.kind === 'slip' || e.kind === 'hit').map((e) => e.kind)

test('a fresh lean lets a head punch go past and leaves him open', () => {
  const b = started()
  const out = exchange(b, 'head', -1)
  assert.deepEqual(kinds(out), ['slip'])
  assert.equal(b.you.footing, 1)
  assert.ok(b.them.open > 0)
})

test('a hook goes past only if you lean away from it, and leaning into it hurts more', () => {
  const away = started()
  assert.deepEqual(kinds(exchange(away, 'hook', 1)), ['slip'])
  const into = started()
  assert.deepEqual(kinds(exchange(into, 'hook', -1)), ['hit'])
  const upright = started()
  exchange(upright, 'hook', 0)
  assert.ok(1 - into.you.footing > 1 - upright.you.footing)
})

test('leaning does nothing against a body punch', () => {
  const b = started()
  moveHand(b, 0.6, 0.8) // the hand up and away, where it covers nothing
  run(b, 0.3)
  assert.deepEqual(kinds(exchange(b, 'body', 1)), ['hit'])
})

test('a lean held too long is stale, so leaning at a feint gets you caught', () => {
  const b = started()
  assert.deepEqual(kinds(exchange(b, 'head', -1, SLIP_FRESH + 0.25)), ['hit'])
})

test('each new lean costs a little breath', () => {
  const b = started()
  b.you.breath = 1
  lean(b, 1)
  run(b, 0.05)
  const after = b.you.breath
  assert.ok(after < 1)
  lean(b, -1)
  run(b, 0.4)
  assert.ok(b.you.breath < after + 0.4 * 0.3) // a second lean took breath again, beyond what came back
})
