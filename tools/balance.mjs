// How hard is each man on the ladder? A scripted player with a human reaction time fights 60 bouts
// against each of them, at three speeds, through the same rules the game uses (src/fight.js).
// The last two rows are a player who only clicks at random, fast and faster.
// Run: npm run balance            (no charm)
//      npm run balance -- iron    (wearing a charm: hawk, iron, wind, bull or shield)
import { newBout, update, moveHand, press, release, lean, ZONES, STYLES, LADDER, rng } from '../src/fight.js'

// react: seconds from seeing his wind-up to moving the hand; read: how often the hand goes to the right
// place; pace: seconds between your own punches
export const SKILLS = {
  new: { react: 0.42, read: 0.6, pace: 1.6 },
  fair: { react: 0.32, read: 0.8, pace: 1.2 },
  good: { react: 0.26, read: 0.92, pace: 0.9 },
}

/** one bout, 60 steps a second; returns 'you' or 'them'. With `slip`, that share of the punches the player
 * reads as head or hook are met with a lean (right for a hook, either way for the head) instead of the hand. */
export function playBout(style, seed, skill, charm = null, slip = 0) {
  const r = rng(seed * 7919 + 1)
  const b = newBout(STYLES[style], seed, charm)
  const dt = 1 / 60
  let seen = null
  let seenAt = 0
  let plan = 'head'
  let attackCool = 1
  let counterAt = null
  let aiming = null
  const at = (z) => moveHand(b, ZONES[z].x, ZONES[z].y)
  const strike = () => {
    press(b)
    release(b)
  }
  at('head')
  for (let t = 0; t < 900 && b.phase !== 'over'; t += dt) {
    update(b, dt)
    if (b.phase !== 'fight') continue
    b.you.move = b.dist > 1.2 ? 1 : 0 // step in to reach
    const p = b.them.punch
    // he is open after a punch was turned aside: strike back after a reaction time
    if (b.them.open > 0 && !b.you.punch) {
      if (counterAt === null) counterAt = t + skill.react * (0.8 + r() * 0.5)
      if (t >= counterAt) {
        strike()
        counterAt = null
      }
      continue
    }
    counterAt = null
    if (p && p.stage === 'wind') {
      // he is drawing back: after a reaction time, put the hand where you think it will land
      if (seen !== p) {
        seen = p
        seenAt = t + skill.react * (0.8 + r() * 0.5)
        plan = r() < skill.read ? p.target : ['head', 'hook', 'body'][Math.floor(r() * 3)]
        if (slip && plan !== 'body' && r() < slip) plan = plan === 'hook' || r() < 0.5 ? 'lean right' : 'lean left'
      }
      if (t >= seenAt) plan.startsWith('lean') ? lean(b, plan === 'lean right' ? 1 : -1) : at(plan)
      aiming = null
    } else if (!p) {
      lean(b, 0)
      seen = null
      attackCool -= dt
      if (attackCool <= 0 && b.you.breath > 0.4 && !b.you.punch) {
        // aim where his guard is not, then strike
        if (!aiming) {
          const open = ['head', 'body', 'hook'].filter((z) => z !== b.them.guard)
          aiming = open[Math.floor(r() * open.length)]
        }
        const zone = aiming === 'hook' ? { x: 0.6, y: 0.2 } : ZONES[aiming]
        moveHand(b, zone.x, zone.y)
        if (Math.hypot(b.you.hand.x - zone.x, b.you.hand.y - zone.y) < 0.05) {
          strike()
          attackCool = skill.pace * (0.6 + r())
          aiming = null
        }
      } else if (attackCool > 0) at('head')
    }
  }
  return b.winner
}

/** a player who never defends: steps in and clicks at random places, about every `every` seconds */
export function mashBout(style, seed, every = 0.35, charm = null) {
  const r = rng(seed * 31 + 5)
  const b = newBout(STYLES[style], seed, charm)
  const dt = 1 / 60
  let next = 0
  for (let t = 0; t < 900 && b.phase !== 'over'; t += dt) {
    update(b, dt)
    if (b.phase !== 'fight') continue
    b.you.move = b.dist > 1.2 ? 1 : 0
    if (t >= next) {
      moveHand(b, r() * 2 - 1, r() * 2 - 1)
      press(b)
      release(b)
      next = t + every * (0.6 + r() * 0.8)
    }
  }
  return b.winner
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const charm = process.argv[2] ?? null
  if (charm) console.log(`wearing the ${charm} charm`)
  for (const [name, skill] of Object.entries(SKILLS)) {
    const row = LADDER.map((m) => {
      let won = 0
      for (let seed = 1; seed <= 60; seed++) if (playBout(m.style, seed, skill, charm) === 'you') won++
      return `${m.name} ${Math.round((won / 60) * 100)}%`
    })
    console.log(`${name.padEnd(5)} (${skill.react} s)`, row.join('  '))
  }
  for (const name of ['new', 'good']) {
    const row = LADDER.map((m) => {
      let won = 0
      for (let seed = 1; seed <= 60; seed++) if (playBout(m.style, seed, SKILLS[name], charm, 0.5) === 'you') won++
      return `${m.name} ${Math.round((won / 60) * 100)}%`
    })
    console.log(`${name.padEnd(5)} + slips half the head punches`, row.join('  '))
  }
  for (const every of [0.2, 0.35]) {
    const row = LADDER.map((m) => {
      let won = 0
      for (let seed = 1; seed <= 60; seed++) if (mashBout(m.style, seed, every, charm) === 'you') won++
      return `${m.name} ${Math.round((won / 60) * 100)}%`
    })
    console.log(`mash  (${every} s)`, row.join('  '))
  }
}
