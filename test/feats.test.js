import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FEATS, featWatcher } from '../src/feats.js'

test('every feat the game can mark is declared for the game page, with the same words', () => {
  const declared = JSON.parse(readFileSync(new URL('../opengame.json', import.meta.url))).achievements
  assert.deepEqual(declared, FEATS)
})

test('a clean two-round win over Sani earns the bout feats', () => {
  const seen = featWatcher()
  const got = []
  const play = (e) => got.push(...seen(e, 'Sani'))
  play({ kind: 'fight', round: 1 })
  play({ kind: 'parry', who: 'you', target: 'head' })
  play({ kind: 'hit', who: 'you', target: 'head', counter: true, heavy: false })
  play({ kind: 'round', winner: 'you', how: 'down', round: 1 })
  play({ kind: 'fight', round: 2 })
  play({ kind: 'hit', who: 'them', target: 'body', counter: false, heavy: false })
  play({ kind: 'round', winner: 'you', how: 'time', round: 2 })
  play({ kind: 'over', winner: 'you' })
  assert.deepEqual(got, ['turned_aside', 'straight_back', 'down_he_goes', 'untouched', 'two_straight', 'first_bout'])
})

test('losing a round on the way rules out two straight', () => {
  const seen = featWatcher()
  const got = []
  for (const e of [
    { kind: 'fight', round: 1 },
    { kind: 'round', winner: 'them', how: 'time', round: 1 },
    { kind: 'fight', round: 2 },
    { kind: 'round', winner: 'you', how: 'time', round: 2 },
    { kind: 'fight', round: 3 },
    { kind: 'round', winner: 'you', how: 'time', round: 3 },
    { kind: 'over', winner: 'you' },
  ]) got.push(...seen(e, 'Danjuma'))
  assert.ok(!got.includes('two_straight'))
  assert.ok(got.includes('champion'))
  assert.equal(got.filter((x) => x === 'untouched').length, 2)
})
