import * as THREE from 'three'
import { buildRing } from './ring.js'
import { makeFighter } from './body.js'
import * as sound from './sound.js'
import { newBout, update as tick, moveHand, press, release, step, aimOf, ZONES, STYLES, LADDER } from './fight.js'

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

// ---------- what the player has done, kept in the browser ----------

const KEY = 'dambe-1'
const save = { reached: 0, beaten: [], muted: false, champion: false }
try {
  Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {})
} catch {}
function keep() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
  } catch {}
}
sound.setMuted(!!save.muted)

// ---------- the other fighter ----------

let index = Math.min(save.reached, LADDER.length - 1)
let them = null
let glint = null
function meet(i) {
  index = i
  const m = LADDER[i]
  if (them) scene.remove(them.group)
  them = makeFighter({ skin: m.skin, cloth: m.cloth })
  scene.add(them.group)
  // his bound fist catches the light as he draws it back: the warning a watching fighter reads
  glint = them.fist.material.clone()
  glint.emissive = new THREE.Color('#ffb060')
  glint.emissiveIntensity = 0
  them.fist.material = glint
  $('their-name').textContent = `${m.name}, ${m.note}`
}
meet(index)

// ---------- the player's own hands, seen from behind the eyes ----------

const skinMat = new THREE.MeshStandardMaterial({ color: '#6a4430', roughness: 0.55 })
const cordMat = them.materials.cord
const openHand = new THREE.Group()
{
  // palm a little cupped, fingers together and up, thumb out: the open hand that fends
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), skinMat)
  palm.scale.set(0.82, 1, 0.32)
  openHand.add(palm)
  const lengths = [0.05, 0.058, 0.055, 0.044]
  lengths.forEach((len, i) => {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, len, 4, 10), skinMat)
    f.position.set(-0.026 + i * 0.0175, 0.05 + len / 2, 0.004)
    f.rotation.z = (i - 1.5) * -0.05
    f.rotation.x = -0.12
    openHand.add(f)
  })
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.04, 4, 10), skinMat)
  thumb.position.set(0.045, 0.006, 0.01)
  thumb.rotation.z = -0.85
  openHand.add(thumb)
  // the forearm runs down from the wrist and out of the bottom of the picture
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.036, 0.55, 16), skinMat)
  const along = new THREE.Vector3(-0.18, -0.9, 0.4).normalize()
  wrist.position.copy(along).multiplyScalar(0.3)
  wrist.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), along)
  openHand.add(wrist)
}
const fist = new THREE.Group()
{
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.048, 20, 14), cordMat)
  ball.scale.set(1, 0.9, 1.1)
  // the forearm runs from the fist back and down out of sight, toward the bottom right corner
  const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 16), cordMat)
  const along = new THREE.Vector3(0.3, -0.55, 0.78).normalize()
  fore.position.copy(along).multiplyScalar(0.27)
  fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), along)
  fist.add(ball, fore)
}
openHand.scale.setScalar(0.85)
camera.add(openHand, fist)
openHand.traverse((m) => m.isMesh && (m.castShadow = false))

// ---------- the bout ----------

let bout = newBout(STYLES[LADDER[index].style], (Math.random() * 1e9) | 0)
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
  if (e.key.toLowerCase() === 'm') {
    sound.setMuted(!sound.isMuted())
    save.muted = sound.isMuted()
    keep()
  }
  if (!started && (e.key === 'Enter' || e.key === ' ')) begin()
})
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
window.addEventListener('blur', () => keys.clear())
document.addEventListener('visibilitychange', () => sound.setHidden(document.hidden))

function begin() {
  sound.start()
  started = true
  $('title').classList.add('gone')
  meet(index)
  bout = newBout(STYLES[LADDER[index].style], (Math.random() * 1e9) | 0)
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

// a few words for someone who has never fought: shown in the first bouts only
let hints = 0
function hint(text) {
  if (save.beaten.length > 0 || hints > 5) return
  hints++
  $('hint').textContent = text
  $('hint').classList.add('show')
  clearTimeout(hint.timer)
  hint.timer = setTimeout(() => $('hint').classList.remove('show'), 3600)
}

function react(e) {
  const w = them.want
  if (e.kind === 'fight' && e.round === 1) hint('Watch his bound fist. Put your open hand where it will land.')
  if (e.kind === 'parry' && e.who === 'you') hint('Turned aside. He is open: click now to strike back.')
  if (e.kind === 'hit' && e.who === 'them' && !e.counter) hint(e.target === 'body' ? 'Fist low by his hip means the body. Drop your hand.' : e.target === 'hook' ? 'Fist out wide means a hook. Move your hand to the left.' : 'Fist back by his ear means the head. Keep your hand up.')
  if (e.kind === 'parry' && e.who === 'them') hint('He guarded that. Point your hand where his guard is not.')
  if (e.kind === 'throw') sound.whoosh(e.heavy)
  if (e.kind === 'hit') sound.hit(e.target, e.counter || e.heavy)
  if (e.kind === 'parry') sound.parry()
  if (e.kind === 'miss') sound.miss()
  if (e.kind === 'fight') sound.roar(0.4)
  if (e.kind === 'round' && e.how === 'down') sound.fall()
  if (e.kind === 'hit' && (e.counter || e.heavy)) sound.roar(0.6)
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
    const m = LADDER[index]
    const won = e.winner === 'you'
    say(won ? `You beat ${m.name}` : `${m.name} wins the bout`, 99)
    if (won) {
      if (!save.beaten.includes(m.name)) save.beaten.push(m.name)
      save.reached = Math.max(save.reached, Math.min(index + 1, LADDER.length - 1))
      if (index === LADDER.length - 1) save.champion = true
      keep()
    }
    setTimeout(() => {
      started = false
      if (won && index < LADDER.length - 1) index++
      showTitle(won ? (index === LADDER.length - 1 && save.champion ? 'You are the champion of the ground.' : `You beat ${m.name}.`) : `${m.name} put you down. Go again.`)
    }, 2800)
  }
}

function showTitle(line) {
  const m = LADDER[index]
  $('msg').classList.remove('show')
  $('title-sub').textContent = line || 'Put a man down twice to win the bout.'
  $('go').textContent = `Fight ${m.name}`
  const list = $('ladder')
  list.replaceChildren(
    ...LADDER.map((x, i) => {
      const li = document.createElement('li')
      li.textContent = x.name
      if (save.beaten.includes(x.name)) li.className = 'beaten'
      if (i === index) li.classList.add('next')
      if (i <= save.reached) {
        li.tabIndex = 0
        li.onclick = () => {
          index = i
          showTitle(line)
        }
      } else li.classList.add('locked')
      return li
    }),
  )
  $('title').classList.remove('gone')
}
showTitle()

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
    // three different draws, so a watching fighter can tell them apart:
    // straight back by the ear for the head, wide out to the side for the hook, down by the hip for the body
    const k = Math.min(1, p.t / p.wind)
    const e = 1 - (1 - k) * (1 - k)
    const back = { head: V(-0.2, 1.74, -0.3), hook: V(-0.58, 1.52, -0.06), body: V(-0.26, 1.04, -0.14) }[p.target]
    w.spear.copy(V(-0.17, 1.52, 0.02)).lerp(back, e)
    w.twist = 0.18 + (p.target === 'hook' ? 0.2 : 0.38) * e
    if (p.target === 'body') {
      w.crouch = 0.06 + 0.14 * e
      w.lean = 0.06 + 0.12 * e
    } else if (p.target === 'head') w.lean = 0.06 - 0.08 * e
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
  const hp = zonePoint(b.you.hand, 0.62)
  handKick = Math.max(0, handKick - dt * 5)
  openHand.position.copy(hp).add(V(0, -0.03, handKick * -0.1))
  openHand.rotation.set(0.1, 0.25 - b.you.hand.x * 0.2, 0.15)
  // the fist: held at the side of the jaw, thrown at what the open hand points to
  const rest = V(0.2, -0.21, -0.52)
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

  sound.drums()
  sound.setHeat(1 - Math.min(bout.you.footing, bout.them.footing))
  beat = sound.beatPhase()
  ring.update(t, dt, beat)
  const p = bout.them.punch
  glint.emissiveIntensity = p && p.stage === 'wind' ? Math.min(1, p.t / p.wind) * 0.9 : Math.max(0, glint.emissiveIntensity - dt * 4)

  // the player's eyes: a little bob, a shake when hit, a fall when down
  shake = Math.max(0, shake - dt * 3)
  flash = Math.max(0, flash - dt * 2.2)
  const down = bout.you.down ? 1 : 0
  camera.position.set((Math.random() - 0.5) * shake * 0.05, 1.62 + Math.sin(t * 5.2) * 0.008 - down * 1.0, 0.42 + (Math.random() - 0.5) * shake * 0.03)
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

if (import.meta.env.DEV) Object.assign(window, { bout: () => bout, fighter: () => them, camera, scene })
