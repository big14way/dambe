// Things worth marking along the way. The ids and words here are the same
// ones opengame.json declares, so the game's page can show them.

export const FEATS = [
  { id: 'turned_aside', title: 'Turned aside', description: 'Turn a punch aside with your open hand.' },
  { id: 'straight_back', title: 'Straight back', description: 'Land a counter right after turning a punch aside.' },
  { id: 'full_weight', title: 'Full weight', description: 'Land a heavy punch.' },
  { id: 'down_he_goes', title: 'Down he goes', description: 'Put a man down.' },
  { id: 'untouched', title: 'Untouched', description: 'Win a round without being hit.' },
  { id: 'first_bout', title: 'First bout', description: 'Beat Sani.' },
  { id: 'two_straight', title: 'Two straight', description: 'Win a bout without losing a round.' },
  { id: 'halfway', title: 'Halfway up', description: 'Beat Audu, the third man.' },
  { id: 'champion', title: 'Champion of the ground', description: 'Beat Danjuma, the last man.' },
  { id: 'every_charm', title: 'Every charm', description: 'Win a bout wearing each of the five charms.' },
  { id: 'slipped', title: 'Slipped it', description: 'Lean out of the way of a punch so that it goes past.' },
]

/** Reads the events of one bout and says which feats they earn. Kept apart from
 *  the page so it can be tested. */
export function featWatcher() {
  let hitInRound = false
  let lostRound = false
  return function earned(e, man) {
    const out = []
    if (e.kind === 'fight') hitInRound = false
    if (e.kind === 'parry' && e.who === 'you') out.push('turned_aside')
    if (e.kind === 'slip') out.push('slipped')
    if (e.kind === 'hit' && e.who === 'you' && e.counter) out.push('straight_back')
    if (e.kind === 'hit' && e.who === 'you' && e.heavy) out.push('full_weight')
    if (e.kind === 'hit' && e.who === 'them') hitInRound = true
    if (e.kind === 'round') {
      if (e.winner === 'you' && e.how === 'down') out.push('down_he_goes')
      if (e.winner === 'you' && !hitInRound) out.push('untouched')
      if (e.winner !== 'you') lostRound = true
    }
    if (e.kind === 'over' && e.winner === 'you') {
      if (!lostRound) out.push('two_straight')
      if (man === 'Sani') out.push('first_bout')
      if (man === 'Audu') out.push('halfway')
      if (man === 'Danjuma') out.push('champion')
    }
    return out
  }
}
