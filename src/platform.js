// The game's link to the page it is hosted on (OpenGame). Everything here is
// optional: away from that page the calls do nothing and the game plays the same.

import { og } from '@opengamehq/sdk'

let linked = false
const can = (what) => linked && Array.isArray(og.capabilities) && og.capabilities.includes(what)

export async function start({ onPause, onMute }) {
  try {
    await og.init()
    linked = true
    og.onPause(onPause)
    og.audio.onHostMute(onMute)
  } catch {
    linked = false
  }
}

// The first playable frame: the man is in the ring and the Fight button works. The page measures the time
// to play from here.
export function playable() {
  try {
    og.ready()
  } catch {}
}

// Post the number of bouts the player has won to the "bouts" board.
export async function postWins(n) {
  if (!can('leaderboards') || n <= 0) return
  try {
    await og.leaderboard('bouts').submit(n)
  } catch {}
}

// Mark an achievement as earned on the page. True once the page has it.
export async function unlock(id) {
  if (!linked) return false
  try {
    return !!(await og.achievements.unlock(id)).ok
  } catch {
    return false
  }
}
