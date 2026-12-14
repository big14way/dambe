// Every sound is made here with the Web Audio API, except one recorded punch (public/audio/CREDITS.txt).
// The drums follow the bout: steady while both men stand, busier when one is hurt.

let audio = null
let master = null
let drumBus = null
let crowdGain = null
let muted = false
let hidden = false
let nextBeat = 0
let step = 0
let heat = 0 // 0 calm, 1 a man is about to go down
let playing = false

function ctx() {
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)()
    master = audio.createGain()
    master.gain.value = muted ? 0 : 0.85
    const limit = audio.createDynamicsCompressor()
    limit.threshold.value = -9
    limit.knee.value = 6
    limit.ratio.value = 12
    limit.attack.value = 0.003
    limit.release.value = 0.2
    master.connect(limit).connect(audio.destination)
    drumBus = audio.createGain()
    drumBus.gain.value = 0.5
    drumBus.connect(master)
  }
  if (audio.state === 'suspended') audio.resume()
  return audio
}

let punchBuf = null
function loadPunch() {
  fetch('audio/punch.mp3')
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
    .then((b) => audio.decodeAudioData(b))
    .then((buf) => (punchBuf = buf))
    .catch(() => {}) // without it the made-in-code hit plays alone
}
const PUNCH_AT = 0.345 // seconds into the recording where the blow lands

export function start() {
  ctx()
  if (!punchBuf && !loadPunch.started) {
    loadPunch.started = true
    loadPunch()
  }
  if (!crowdGain) crowdBed()
  playing = true
}
export function setMuted(on) {
  muted = on
  if (master) master.gain.setTargetAtTime(on || hidden ? 0 : 0.85, audio.currentTime, 0.05)
}
export function setHidden(on) {
  hidden = on
  setMuted(muted)
}
export const isMuted = () => muted
export function setHeat(h) {
  heat = Math.max(0, Math.min(1, h))
}

function noiseBuffer(seconds) {
  const a = ctx()
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * seconds), a.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return buf
}
let shortNoise = null

function burst({ at = 0, len = 0.1, type = 'lowpass', from = 2000, to = 400, q = 0.8, gain = 0.5, out = master }) {
  const a = ctx()
  const t = a.currentTime + at
  if (!shortNoise) shortNoise = noiseBuffer(1.2)
  const src = a.createBufferSource()
  src.buffer = shortNoise
  const f = a.createBiquadFilter()
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len)
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  src.connect(f).connect(g).connect(out)
  src.start(t, Math.random() * 0.8, len + 0.05)
}

function tone({ at = 0, freq = 100, to = null, len = 0.2, gain = 0.5, type = 'sine', out = master, attack = 0.004 }) {
  const a = ctx()
  const t = a.currentTime + at
  const o = a.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len)
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + len + 0.05)
}

// ---------- the fight ----------

function recorded(rate, gain) {
  const a = ctx()
  const src = a.createBufferSource()
  src.buffer = punchBuf
  src.playbackRate.value = rate * (0.95 + Math.random() * 0.1)
  const g = a.createGain()
  g.gain.value = gain
  src.connect(g).connect(master)
  src.start(a.currentTime, PUNCH_AT, 0.45)
}

export function hit(where, big) {
  if (!audio) return
  const k = big ? 1.5 : 1
  if (punchBuf) {
    // the recording carries the slap of it; a short low thump under it carries the weight
    recorded(where === 'body' ? 0.78 : where === 'hook' ? 0.92 : 1.05, (where === 'body' ? 0.8 : 0.9) * (big ? 1.25 : 1))
    tone({ freq: where === 'body' ? 85 : 120, to: 45, len: 0.18, gain: 0.45 * k })
    return
  }
  if (where === 'body') {
    tone({ freq: 95, to: 45, len: 0.22, gain: 0.7 * k })
    burst({ len: 0.12, from: 900, to: 200, gain: 0.5 * k })
  } else {
    tone({ freq: 140, to: 60, len: 0.16, gain: 0.55 * k })
    burst({ len: 0.09, type: 'bandpass', from: 2400, to: 700, q: 1.2, gain: 0.7 * k })
    burst({ at: 0.005, len: 0.05, type: 'highpass', from: 3000, to: 1500, gain: 0.25 * k })
  }
}
export function parry() {
  if (!audio) return
  burst({ len: 0.06, type: 'bandpass', from: 3200, to: 1800, q: 2, gain: 0.55 })
  tone({ freq: 320, to: 180, len: 0.06, gain: 0.15 })
}
export function whoosh(heavy) {
  if (!audio) return
  burst({ len: heavy ? 0.28 : 0.17, type: 'bandpass', from: 500, to: 2600, q: 1.4, gain: heavy ? 0.22 : 0.14 })
}
export function miss() {
  if (!audio) return
  burst({ len: 0.22, type: 'bandpass', from: 700, to: 2200, q: 1.1, gain: 0.12 })
}
export function fall() {
  if (!audio) return
  tone({ freq: 70, to: 32, len: 0.5, gain: 0.9 })
  burst({ len: 0.5, from: 600, to: 80, gain: 0.6 })
  roar(1)
}

// ---------- the crowd ----------

function crowdBed() {
  const a = ctx()
  const src = a.createBufferSource()
  src.buffer = noiseBuffer(4)
  src.loop = true
  const f = a.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = 700
  f.Q.value = 0.6
  crowdGain = a.createGain()
  crowdGain.gain.value = 0.035
  src.connect(f).connect(crowdGain).connect(master)
  src.start()
}
export function roar(n = 0.5) {
  if (!crowdGain) return
  const t = audio.currentTime
  crowdGain.gain.cancelScheduledValues(t)
  crowdGain.gain.setTargetAtTime(0.035 + 0.16 * n, t, 0.05)
  crowdGain.gain.setTargetAtTime(0.035, t + 0.35 + n * 0.6, 0.5)
}

// ---------- the drums: a low drum on the beat and a talking drum that bends its note ----------

const LOW = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0]
const TALK = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]
const BUSY = [0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 1, 1]

function low(at, g) {
  tone({ at, freq: 82, to: 52, len: 0.32, gain: 0.8 * g, out: drumBus })
  burst({ at, len: 0.05, from: 700, to: 200, gain: 0.2 * g, out: drumBus })
}
function talk(at, up, g) {
  const f = up ? 210 : 260
  tone({ at, freq: f, to: up ? f * 1.45 : f * 0.7, len: 0.16, gain: 0.32 * g, type: 'triangle', out: drumBus })
  burst({ at, len: 0.03, type: 'highpass', from: 2500, to: 1500, gain: 0.08 * g, out: drumBus })
}

const downbeats = [] // when each scheduled beat sounds, in audio time
let beatLen = 0.5
export function drums() {
  if (!audio || !playing) return
  const a = audio
  const spb = 60 / (118 + heat * 22) / 4 // sixteenth notes
  beatLen = spb * 4
  if (nextBeat < a.currentTime) nextBeat = a.currentTime + 0.05
  while (nextBeat < a.currentTime + 0.2) {
    const at = nextBeat - a.currentTime
    const i = step % 16
    if (i % 4 === 0) downbeats.push(nextBeat)
    if (LOW[i]) low(at, 1)
    if (TALK[i]) talk(at, (step >> 2) % 3 === 1, 0.8 + heat * 0.4)
    if (BUSY[i] && heat > 0.45) talk(at, i % 2 === 0, 0.6)
    nextBeat += spb
    step++
  }
}
/** how far through the current beat we are, 0 as a beat sounds: the drummers' hands follow it */
export function beatPhase() {
  if (!audio || !playing) return ((performance.now() / 1000) * 2) % 1
  const now = audio.currentTime
  while (downbeats.length > 1 && downbeats[1] <= now) downbeats.shift()
  if (!downbeats.length || downbeats[0] > now) return 0
  return Math.min(0.999, (now - downbeats[0]) / beatLen)
}
