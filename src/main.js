import * as THREE from 'three'
import { buildRing } from './ring.js'
import { makeFighter } from './body.js'
import { newBout, update as tick, moveHand, press, release, step, aimOf, ZONES, STYLES } from './fight.js'

const $ = (id) => document.getElementById(id)
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

// ---------- picture ----------

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
renderer.outputColorSpace = THREE.SRGBColorSpace
document.body.prepend(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(56, 1, 0.03, 200)
scene.add(camera)
const ring = buildRing(scene)

const PIXELS = 9e6
let thrift = 1
function sharpness(w, h) {
  const most = Math.min(window.devicePixelRatio, 2, Math.sqrt(PIXELS / (w * h)))
  return Math.max(Math.min(0.75, most), most * thrift)
}
function fit() {
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setPixelRatio(sharpness(w, h))
  renderer.setSize(w, h)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', fit)
fit()

// ---------- the other fighter ----------

const them = makeFighter({ skin: '#5b3a25', cloth: ['#ece3cf', '#1f3a7a', '#a8322a'] })
scene.add(them.group)

// ---------- the player's own hands, seen from behind the eyes ----------

const skinMat = new THREE.MeshStandardMaterial({ color: '#6a4430', roughness: 0.55 })
const cordMat = them.materials.cord
const openHand = new THREE.Group()
{
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.026), skinMat)
  openHand.add(palm)
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.06 - Math.abs(i - 1.5) * 0.008, 4, 8), skinMat)
    f.position.set(-0.03 + i * 0.02, 0.085, 0)
    f.rotation.z = (i - 1.5) * -0.06
    openHand.add(f)
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.045, 4, 8), skinMat)
  thumb.position.set(0.055, 0.0, 0.005)
  thumb.rotation.z = -0.9
  openHand.add(thumb)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.5, 14), skinMat)
  arm.position.set(-0.03, -0.12, 0.22)
  arm.rotation.x = 1.15
  openHand.add(arm)
}
const fist = new THREE.Group()
{
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), cordMat)
  ball.scale.set(1, 0.9, 1.1)
  const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.42, 16), cordMat)
  fore.position.set(0, -0.02, 0.22)
  fore.rotation.x = Math.PI / 2
  fist.add(ball, fore)
}
camera.add(openHand, fist)
openHand.traverse((m) => m.isMesh && (m.castShadow = false))

// ---------- the bout ----------

let bout = newBout(STYLES.steady, (Math.random() * 1e9) | 0)
const mouse = { x: 0, y: 0.25 }
let started = false

function screenToHand(e) {
  const r = renderer.domElement.getBoundingClientRect()
  const x = ((e.clientX - r.left) / r.width) * 2 - 1
  const y = -(((e.clientY - r.top) / r.height) * 2 - 1)
  return { x: Math.max(-1, Math.min(1, x * 1.15)), y: Math.max(-1, Math.min(1, y * 1.15)) }
}
renderer.domElement.addEventListener('pointermove', (e) => {
  const p = screenToHand(e)
  mouse.x = p.x
  mouse.y = p.y
  moveHand(bout, p.x, p.y)
})
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  if (!started) return begin()
  press(bout)
})
window.addEventListener('pointerup', (e) => e.button === 0 && release(bout))
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault())
$('go').addEventListener('click', (e) => {
  e.stopPropagation()
  begin()
})
const keys = new Set()
window.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase())
  if (!started && (e.key === 'Enter' || e.key === ' ')) begin()
})
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
window.addEventListener('blur', () => keys.clear())

function begin() {
  started = true
  $('title').classList.add('gone')
  bout = newBout(STYLES.steady, (Math.random() * 1e9) | 0)
  moveHand(bout, mouse.x, mouse.y)
}

// ---------- what happens, shown ----------

let shake = 0
let flash = 0
let fistKick = 0
let handKick = 0
let message = ''
let messageT = 0
function say(text, secs = 1.4) {
  message = text
  messageT = secs
  $('msg').textContent = text
  $('msg').classList.add('show')
}

function react(e) {
  const w = them.want
  if (e.kind === 'hit' && e.who === 'you') {
    const back = e.counter ? 0.2 : 0.12
    if (e.target === 'body') {
      w.crouch = 0.2
      w.lean = 0.3
      w.snap.set(0, -0.02, -0.04)
    } else w.snap.set(e.target === 'hook' ? -0.1 : 0.02, 0.01, -back)
    ring.cheer(e.counter ? 0.7 : 0.3)
    if (e.counter) say('Counter!', 0.9)
  }
  if (e.kind === 'hit' && e.who === 'them') {
    shake = e.target === 'body' ? 0.5 : 0.9
    flash = e.target === 'body' ? 0.45 : 0.75
    ring.cheer(0.3)
  }
  if (e.kind === 'parry' && e.who === 'you') {
    handKick = 1
    say('Turned aside', 0.7)
  }
  if (e.kind === 'parry' && e.who === 'them') say('Blocked', 0.6)
  if (e.kind === 'miss' && e.who === 'you') say('Too far', 0.6)
  if (e.kind === 'winded') say('Out of breath', 0.7)
  if (e.kind === 'fight') say(`Round ${e.round}`, 1.1)
  if (e.kind === 'round') {
    ring.cheer(1)
    const who = e.winner === 'you' ? 'You take' : 'He takes'
    say(e.how === 'down' ? `Down! ${who} the round` : `Time. ${who} the round`, 2.6)
  }
  if (e.kind === 'over') {
    say(e.winner === 'you' ? 'You win the bout' : 'He wins the bout', 99)
    setTimeout(() => {
      started = false
      $('title').classList.remove('gone')
      $('title-sub').textContent = e.winner === 'you' ? 'You won. Click to fight again.' : 'He won. Click to fight again.'
    }, 2600)
  }
}

// where a zone on the player's screen is, in the camera's own space, at a depth
function zonePoint(z, depth = 0.45) {
  const hh = depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  const hw = hh * camera.aspect
  return V(z.x * Math.min(hw, hh * 1.6) * 0.75, z.y * hh * 0.75 - 0.02, -depth)
}

function poseThem(dt) {
  const b = bout
  const s = b.them
  const w = them.want
  const local = (p) => them.group.worldToLocal(p.clone())
  w.crouch += (0.06 + (1 - s.footing) * 0.08 - w.crouch) * Math.min(1, dt * 3)
  w.lean += (0.06 - w.lean) * Math.min(1, dt * 3)
  w.sway = s.footing < 0.35 ? Math.sin(b.t * 3) * (0.35 - s.footing) * 3 : 0
  w.down = s.down ? 1 : 0
  // the open hand guards what it was told to
  const guard = { head: V(0.05, 1.56, 0.3), body: V(0.02, 1.18, 0.32), hook: V(0.2, 1.6, 0.2) }[s.guard]
  w.lead.copy(s.open > 0 ? V(0.18, 1.2, 0.25) : guard)
  w.twist = 0.18
  w.fast = false
  const p = s.punch
  if (!p) w.spear.set(-0.17, 1.52, 0.02)
  else if (p.stage === 'wind') {
    const k = Math.min(1, p.t / p.wind)
    w.spear.copy(p.target === 'body' ? V(-0.27, 1.2, -0.12) : V(-0.27, 1.66, -0.2)).lerp(V(-0.17, 1.52, 0.02), 1 - k)
    w.twist = 0.18 + 0.32 * k
    w.crouch += p.target === 'body' ? 0.1 * k : 0
  } else if (p.stage === 'go') {
    const at = camera.localToWorld(zonePoint(ZONES[p.target], 0.12))
    const k = Math.min(1, p.t / p.go)
    const from = p.target === 'hook' ? V(-0.5, 1.6, 0.1) : V(-0.2, 1.5, 0.1)
    const to = local(at)
    const mid = from.clone().lerp(to, k)
    if (p.target === 'hook') mid.x -= Math.sin(k * Math.PI) * 0.25
    w.spear.copy(mid)
    w.twist = 0.5 - 0.7 * k
    w.fast = true
    w.lean = 0.15
  } else {
    w.spear.lerp(V(-0.17, 1.52, 0.02), 0.2)
    w.twist = -0.1
  }
}

function poseHands(dt) {
  const b = bout
  const hp = zonePoint(b.you.hand, 0.42)
  handKick = Math.max(0, handKick - dt * 5)
  openHand.position.copy(hp).add(V(-0.02, -0.02, handKick * -0.08))
  openHand.rotation.set(0.1, 0.25 - b.you.hand.x * 0.2, 0.15)
  // the fist: held at the side of the jaw, thrown at what the open hand points to
  const rest = V(0.17, -0.19, -0.34)
  const p = b.you.punch
  let at = rest.clone()
  if (p) {
    const target = aimOf(b.you.hand.x, b.you.hand.y)
    const j = them.joints
    const world = target === 'body' ? j.chest.clone().add(V(0, -0.15, 0)) : j.head.clone()
    if (target === 'hook') world.x += 0.1
    const aim = camera.worldToLocal(them.group.localToWorld(world.clone()))
    const reach = aim.clone().sub(rest)
    reach.setLength(Math.min(reach.length() - 0.05, 0.75))
    const far = rest.clone().add(reach)
    if (target === 'hook') far.x -= 0.0
    if (p.stage === 'wind') at = rest.clone().add(V(0.03, 0.02, 0.06 * Math.min(1, p.t / p.wind)))
    else if (p.stage === 'go') {
      const k = Math.min(1, p.t / p.go)
      at = rest.clone().lerp(far, k)
      if (target === 'hook') at.x += Math.sin(k * Math.PI) * 0.18
    } else at = far.clone().lerp(rest, Math.min(1, p.t / 0.3))
  } else if (b.you.holding && b.you.hold > 0.15) at = rest.clone().add(V(0.04, 0.03, 0.09)).add(V((Math.random() - 0.5) * 0.004, 0, 0))
  fist.position.lerp(at, Math.min(1, dt * 30))
  fist.rotation.set(-0.2, -0.15, -0.3)
  fistKick = 0
}

const hud = {
  their: $('their-footing'),
  your: $('your-footing'),
  breath: $('your-breath'),
  clock: $('clock'),
  pipsYou: $('pips-you'),
  pipsThem: $('pips-them'),
  flash: $('flash'),
}
function drawHud() {
  const b = bout
  hud.their.style.transform = `scaleX(${b.them.footing})`
  hud.your.style.transform = `scaleX(${b.you.footing})`
  hud.breath.style.transform = `scaleX(${b.you.breath})`
  hud.clock.textContent = Math.ceil(b.clock)
  hud.pipsYou.textContent = '●'.repeat(b.you.rounds) + '○'.repeat(2 - b.you.rounds)
  hud.pipsThem.textContent = '●'.repeat(b.them.rounds) + '○'.repeat(2 - b.them.rounds)
  hud.flash.style.opacity = flash
}

// ---------- the loop ----------

let last = performance.now()
let beat = 0
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  const t = now / 1000

  if (started) {
    step(bout, (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0))
    tick(bout, dt)
    for (const e of bout.events) react(e)
  }
  them.group.position.set(0, 0, -bout.dist)
  poseThem(dt)
  them.update(dt, t)
  poseHands(dt)

  beat = (t * 2.1) % 1
  ring.update(t, dt, beat)

  // the player's eyes: a little bob, a shake when hit, a fall when down
  shake = Math.max(0, shake - dt * 3)
  flash = Math.max(0, flash - dt * 2.2)
  const down = bout.you.down ? 1 : 0
  camera.position.set((Math.random() - 0.5) * shake * 0.05, 1.62 + Math.sin(t * 5.2) * 0.008 - down * 1.0, (Math.random() - 0.5) * shake * 0.03)
  camera.rotation.set(-0.08 + down * 0.5, 0, down * 0.3)
  if (messageT > 0) {
    messageT -= dt
    if (messageT <= 0) $('msg').classList.remove('show')
  }
  void message
  drawHud()
  renderer.render(scene, camera)
}
requestAnimationFrame(frame)

if (import.meta.env.DEV) Object.assign(window, { bout: () => bout, them, camera, scene })
