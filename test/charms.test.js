import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newBout, update, covers, charmMods, CHARMS, STYLES, LADDER, PARRY } from '../src/fight.js'

// put one of his punches a moment from landing, with the open hand somewhere else
function incoming(charm, target, hand = { x: 0.9, y: 0.9 }) {
  const b = newBout(STYLES.steady, 3, charm)
  b.phase = 'fight'
  b.dist = 1.0
  b.them.rest = 99
  b.you.hand = { ...hand }
  b.you.want = { ...hand }
  b.them.punch = { target, heavy: false, stage: 'go', t: 0, wind: 0.5, go: 0.01, feint: false }
  update(b, 0.02)
  return b
}

test('every charm is won from a man on the ladder, gives something and takes something', () => {
  const names = LADDER.map((m) => m.name)
  for (const c of Object.values(CHARMS)) {
    assert.ok(names.includes(c.from), c.name)
    assert.ok(c.gives.length > 10 && c.takes.length > 10, c.name)
  }
})

test('no charm is the plain fight', () => {
  const b = newBout(STYLES.steady, 1)
  assert.equal(b.charm, null)
  assert.deepEqual(b.you.mods, charmMods(null))
  assert.equal(newBout(STYLES.steady, 1, 'nonsense').charm, null)
})

test('the iron charm takes less footing and breath from a body blow', () => {
  const plain = incoming(null, 'body')
  const iron = incoming('iron', 'body')
  assert.ok(plain.events.some((e) => e.kind === 'hit'))
  assert.ok(1 - iron.you.footing < (1 - plain.you.footing) * 0.7)
  assert.ok(iron.you.breath > plain.you.breath)
})

test('the shield charm turns a punch aside from further off', () => {
  const near = { x: 0, y: 0.28 + PARRY + 0.05 } // just outside a plain open hand's reach of the head
  assert.equal(covers(near, 'head'), false)
  assert.equal(covers(near, 'head', charmMods('shield').parry), true)
  assert.ok(incoming('shield', 'head', near).events.some((e) => e.kind === 'parry'))
  assert.ok(incoming(null, 'head', near).events.some((e) => e.kind === 'hit'))
})

test("the hawk's charm leaves him open longer after a parry", () => {
  const head = { x: 0, y: 0.28 }
  const plain = incoming(null, 'head', head)
  const hawk = incoming('hawk', 'head', head)
  assert.ok(hawk.them.open > plain.them.open)
})
