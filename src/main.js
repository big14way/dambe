import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { buildRing } from './ring.js'
import { makeDust } from './dust.js'
import { buildCrowd } from './crowd.js'
import { loadFighters, loadBody, makeFighter, makeArms, cordMaterial } from './body.js'
import * as sound from './sound.js'
import { newBout, update as tick, moveHand, press, release, step, lean, aimOf, ZONES, STYLES, LADDER, CHARMS } from './fight.js'
import * as platform from './platform.js'
import { FEATS, featWatcher } from './feats.js'

const $ = (id) => document.getElementById(id)
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

// ---------- picture ----------

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
renderer.outputColorSpace = THREE.SRGBColorSpace
document.body.prepend(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(56, 1, 0.03, 200)
scene.add(camera)
// where the eyes would be without a lean: his punch is aimed there, so a slip makes it go past
const eyes = new THREE.Object3D()
const ring = buildRing(scene)
const dust = makeDust(scene)
const dusted = { them: false, you: false, stepT: 0, foot: 0 } // falls already raised, and the next step's puff

// after the picture is drawn: a soft glow on the brightest light, then a warm grade, a darker edge and fine grain
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }))
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.55, 0.9)
composer.addPass(bloom)
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, hurt: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float hurt; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.25, length(d * vec2(1.1, 1.0)));
      c.rgb *= mix(0.55, 1.0, v);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.05, 0.98, 0.9), 0.5);
      c.rgb = mix(c.rgb, vec3(0.6, 0.05, 0.02), hurt * (1.0 - v) * 0.8);
      c.rgb += (hash(vUv * 900.0 + time) - 0.5) * 0.025;
      gl_FragColor = c;
    }`,
})
composer.addPass(grade)
composer.addPass(new OutputPass())

const PIXELS = 9e6
let thrift = 1
function sharpness(w, h) {
  const most = Math.min(window.devicePixelRatio, 2, Math.sqrt(PIXELS / (w * h)))
  return Math.max(Math.min(0.75, most), most * thrift)
}
// on a slow machine the picture gets coarser, step by step, until frames come quickly enough
// (below about 26 a second; a browser saving energy holds pages at 30, and that is left alone)
const slow = { t: 0, n: 0 }
function watchSpeed(rawDt) {
  if (document.hidden || thrift <= 0.5) return
  slow.t += rawDt
  slow.n++
  if (slow.t < 2.5) return
  if (slow.t / slow.n > 0.038) {
    thrift = Math.max(0.5, thrift * 0.8)
    fit()
  }
  slow.t = slow.n = 0
}
function fit() {
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setPixelRatio(sharpness(w, h))
  renderer.setSize(w, h)
  composer.setPixelRatio(renderer.getPixelRatio())
  composer.setSize(w, h)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', fit)
fit()

// ---------- what the player has done, kept in the browser ----------

const KEY = 'dambe-1'
const save = { reached: 0, beaten: [], muted: false, champion: false, wins: 0, feats: {}, charm: null, charmWins: {}, slipTold: false }
try {
  Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {})
} catch {}
function keep() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
  } catch {}
}
sound.setMuted(!!save.muted)
if (!save.feats || typeof save.feats !== 'object') save.feats = {}
if (!save.charmWins || typeof save.charmWins !== 'object') save.charmWins = {}
// a charm is worn only once it has been won from its man
const charmWon = (id) => !!CHARMS[id] && save.beaten.includes(CHARMS[id].from)
const worn = () => (charmWon(save.charm) ? save.charm : null)

// the page the game is played on can pause it and silence it
let paused = false
let hostMuted = false
const hush = () => sound.setHidden(document.hidden || paused || hostMuted)

// feats: 1 = earned here, 2 = the page has it too
const toasts = []
function nextToast() {
  if (nextToast.busy || !toasts.length) return
  const f = toasts.shift()
  nextToast.busy = true
  $('toast-title').textContent = f.title
  $('toast-text').textContent = f.description
  $('toast').classList.add('show')
  setTimeout(() => {
    $('toast').classList.remove('show')
    setTimeout(() => {
      nextToast.busy = false
      nextToast()
    }, 300)
  }, 3200)
}
function earn(id) {
  if (!save.feats[id]) {
    save.feats[id] = 1
    toasts.push(FEATS.find((f) => f.id === id))
    nextToast()
    keep()
  }
  if (save.feats[id] === 1)
    platform.unlock(id).then((ok) => {
      if (!ok) return
      save.feats[id] = 2
      keep()
    })
}

// ---------- the other fighter ----------

let index = Math.min(save.reached, LADDER.length - 1)
// each man's body (tools/make-fighters.py), skin and height
const LOOK = {
  Sani: { body: 'sani', skin: 'young', height: 1.76 },
  Bala: { body: 'bala', skin: 'middleage', height: 1.74, tint: '#f2e4da' },
  Audu: { body: 'audu', skin: 'young', height: 1.77, tint: '#fff2ea' },
  Tanko: { body: 'tanko', skin: 'young', height: 1.84, tint: '#e8d8cc' },
  Garba: { body: 'garba', skin: 'middleage', height: 1.82, tint: '#e4d2c4' },
  Danjuma: { body: 'danjuma', skin: 'young', height: 1.86, tint: '#d9c6b8' },
}
let A = null // the loaded bodies
let them = null
let glint = null
// the loaded bodies and skins serve every fighter; what was made for one man goes with him
let shared = null
let sharedFrom = 0 // how many bodies had come when the list was made; they keep arriving after the first bout
function letGo(f) {
  if (!shared || sharedFrom !== Object.keys(A.models).length) {
    sharedFrom = Object.keys(A.models).length
    shared = new Set(Object.values(A.skins))
    for (const s of Object.values(A.models))
      s.traverse((o) => {
        if (o.geometry) shared.add(o.geometry)
        for (const m of [o.material ?? []].flat()) shared.add(m)
      })
  }
  f.group.traverse((o) => {
    o.skeleton?.dispose() // his own copy of the bones, with the texture that carries them
    if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose()
    for (const m of [o.material ?? []].flat()) {
      if (shared.has(m)) continue
      for (const v of Object.values(m)) if (v?.isTexture && !shared.has(v)) v.dispose()
      m.dispose()
    }
  })
}
function meet(i) {
  index = i
  const m = LADDER[i]
  $('their-name').textContent = `${m.name}, ${m.note}`
  if (!A) return
  if (!A.models[LOOK[m.name].body]) {
    // his body has not come yet: the button waits for it
    $('go').disabled = true
    loadBody(A, LOOK[m.name].body).then(() => {
      if (index !== i) return
      meet(i)
      $('go').disabled = false
    })
    return
  }
  if (them && them.look === m.name && !them.fought) return // he is already here, fresh
  if (them) {
    scene.remove(them.group)
    letGo(them)
  }
  them = makeFighter({ ...LOOK[m.name], cloth: m.cloth }, A)
  them.look = m.name
  scene.add(them.group)
  // his bound fist catches the light as he draws it back: the warning a watching fighter reads
  glint = them.fist.material.clone()
  glint.emissive = new THREE.Color('#ffb060')
  glint.emissiveIntensity = 0
  them.fist.material = glint
}
let crowd = null
let arms = null
function cheer(n) {
  ring.cheer(n)
  crowd?.cheer(n)
}
loadFighters(LOOK[LADDER[index].name].body).then((a) => {
  A = a
  meet(index)
  $('go').disabled = false
  crowd = buildCrowd(scene, ring.RING, ring.cones) // after the fighter: he matters more
  // then the other men, one at a time, so none of it slows the crowd
  crowd.loaded.then(() => LADDER.reduce((chain, m) => chain.then(() => loadBody(A, LOOK[m.name].body).catch(() => null)), Promise.resolve()))
  // the player's own arms; the plain hands stay on as the points they reach for
  arms = makeArms(A, camera)
  if (arms) openHand.visible = fist.visible = false
  requestAnimationFrame(() => requestAnimationFrame(platform.playable)) // once a frame with him in it is drawn
})

// ---------- the player's own hands, seen from behind the eyes ----------

const skinMat = new THREE.MeshStandardMaterial({ color: '#6a4430', roughness: 0.55 })
const cordMat = cordMaterial()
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
let feats = featWatcher()
let tally = { turned: 0, slipped: 0, counters: 0, heavy: 0 }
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
document.addEventListener('visibilitychange', hush)

function begin() {
  if (!A) return
  sound.start()
  started = true
  $('title').classList.add('gone')
  meet(index)
  if (them) them.fought = true
  bout = newBout(STYLES[LADDER[index].style], (Math.random() * 1e9) | 0, worn())
  $('worn').textContent = worn() ? `Wearing the ${CHARMS[worn()].name}` : ''
  feats = featWatcher()
  tally = { turned: 0, slipped: 0, counters: 0, heavy: 0 }
  $('tally').textContent = ''
  moveHand(bout, mouse.x, mouse.y)
}

// ---------- what happens, shown ----------

let shake = 0
let hitStop = 0 // a landed punch holds the fight still for a moment, so it is felt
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
let coverSeen = false
function hint(text, always = false) {
  if (!always && (save.beaten.length > 0 || hints > 5)) return
  hints++
  $('hint').textContent = text
  $('hint').classList.add('show')
  clearTimeout(hint.timer)
  hint.timer = setTimeout(() => $('hint').classList.remove('show'), 3600)
}

function react(e) {
  const w = them.want
  for (const id of feats(e, LADDER[index].name)) earn(id)
  if (e.kind === 'parry' && e.who === 'you') tally.turned++
  if (e.kind === 'slip') tally.slipped++
  if (e.kind === 'hit' && e.who === 'you' && e.counter) tally.counters++
  if (e.kind === 'hit' && e.who === 'you' && e.heavy) tally.heavy++
  if (e.kind === 'fight' && e.round === 1) hint('Watch his bound fist. Put your open hand where it will land.')
  if (e.kind === 'fight' && e.round === 1 && save.beaten.length > 0 && !save.slipTold) {
    // once the open hand is learned: the head can get out of the way too
    save.slipTold = true
    keep()
    hint('As his fist comes, lean with A or D and the punch goes past. A hook comes from your left: lean right.', true)
  }
  if (e.kind === 'slip') hint('Slipped. He is open: click now to strike back.')
  if (e.kind === 'parry' && e.who === 'you') hint('Turned aside. He is open: click now to strike back.')
  if (e.kind === 'hit' && e.who === 'them' && !e.counter) hint(e.target === 'body' ? 'Fist low by his hip means the body. Drop your hand.' : e.target === 'hook' ? 'Fist out wide means a hook. Move your hand to the left.' : 'Fist back by his ear means the head. Keep your hand up.')
  if (e.kind === 'parry' && e.who === 'them') hint('He guarded that. Point your hand where his guard is not.')
  if (e.kind === 'cover' && !coverSeen) {
    coverSeen = true
    hint('Punch after punch and he covers his head, then answers. Go to the body, or wait for him to open.', true)
  }
  if (e.kind === 'throw') sound.whoosh(e.heavy)
  if (e.kind === 'hit') sound.hit(e.target, e.counter || e.heavy)
  if (e.kind === 'parry') sound.parry()
  if (e.kind === 'slip') sound.miss()
  if (e.kind === 'miss') sound.miss()
  if (e.kind === 'fight') sound.roar(0.4)
  if (e.kind === 'round' && e.how === 'down') sound.fall()
  if (e.kind === 'hit' && (e.counter || e.heavy)) sound.roar(0.6)
  if (e.kind === 'hit') hitStop = Math.max(hitStop, e.counter || e.heavy ? 0.1 : 0.05)
  if (e.kind === 'hit' && e.who === 'you') {
    const back = e.counter ? 0.2 : 0.12
    if (e.target === 'body') {
      w.crouch = 0.2
      w.lean = 0.3
      w.snap.set(0, -0.02, -0.04)
    } else w.snap.set(e.target === 'hook' ? -0.1 : 0.02, 0.01, -back)
    cheer(e.counter ? 0.7 : 0.3)
    if (e.counter) say('Counter!', 0.9)
  }
  if (e.kind === 'hit' && e.who === 'them') {
    shake = e.target === 'body' ? 0.5 : 0.9
    flash = e.target === 'body' ? 0.45 : 0.75
    cheer(0.3)
  }
  if (e.kind === 'parry' && e.who === 'you') {
    handKick = 1
    say('Turned aside', 0.7)
  }
  if (e.kind === 'parry' && e.who === 'them') say('Blocked', 0.6)
  if (e.kind === 'slip') {
    say('Slipped', 0.7)
    cheer(0.25)
  }
  if (e.kind === 'miss' && e.who === 'you') say('Too far', 0.6)
  if (e.kind === 'winded') say('Out of breath', 0.7)
  if (e.kind === 'fight') say(`Round ${e.round}`, 1.1)
  if (e.kind === 'round') {
    cheer(1)
    const who = e.winner === 'you' ? 'You take' : 'He takes'
    say(e.how === 'down' ? `Down! ${who} the round` : `Time. ${who} the round`, 2.6)
  }
  if (e.kind === 'over') {
    const m = LADDER[index]
    const won = e.winner === 'you'
    say(won ? `You beat ${m.name}` : `${m.name} wins the bout`, 99)
    if (won) {
      if (!save.beaten.includes(m.name)) {
        save.beaten.push(m.name)
        // the charm he wore is yours now
        for (const c of Object.values(CHARMS)) if (c.from === m.name) toasts.push({ title: `${c.name} won`, description: `${c.gives}; ${c.takes}. Choose it before a bout.` })
        nextToast()
      }
      if (bout.charm) save.charmWins[bout.charm] = 1
      if (Object.keys(CHARMS).every((id) => save.charmWins[id])) earn('every_charm')
      save.reached = Math.max(save.reached, Math.min(index + 1, LADDER.length - 1))
      if (index === LADDER.length - 1) save.champion = true
      save.wins = (save.wins || 0) + 1
      keep()
      platform.postWins(save.wins)
    }
    const b = bout
    const n = (k, one, many) => `${k} ${k === 1 ? one : many}`
    const did = []
    if (tally.turned) did.push(`turned ${tally.turned} aside`)
    if (tally.slipped) did.push(`slipped ${tally.slipped}`)
    if (tally.counters) did.push(`countered ${n(tally.counters, 'time', 'times')}`)
    if (tally.heavy) did.push(`landed ${tally.heavy} heavy`)
    const landed = b.you.landed ? n(b.you.landed, 'punch', 'punches') : 'no punches'
    const took = b.them.landed ? b.them.landed : 'none'
    $('tally').textContent = `You landed ${landed} and took ${took}.` + (did.length ? ` You ${did.length > 1 ? did.slice(0, -1).join(', ') + ' and ' + did.at(-1) : did[0]}.` : '')
    setTimeout(() => {
      started = false
      if (won && index < LADDER.length - 1) index++
      meet(index) // the next man, or the same one on his feet again
      showTitle(won ? (m === LADDER.at(-1) ? 'You are the champion of the ground.' : `You beat ${m.name}.`) : `${m.name} put you down. Go again.`)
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
          meet(i) // he steps up behind the title
          showTitle(line)
        }
      } else li.classList.add('locked')
      return li
    }),
  )
  // the charms: shown once the first has been won
  $('charms').hidden = !Object.keys(CHARMS).some(charmWon)
  const words = () => {
    const c = CHARMS[worn()]
    $('charm-words').textContent = c ? `${c.gives}; ${c.takes}.` : 'No charm: the plain fight.'
  }
  $('charm-list').replaceChildren(
    ...[null, ...Object.keys(CHARMS)].map((id) => {
      const li = document.createElement('li')
      const c = CHARMS[id]
      li.textContent = c ? c.name : 'No charm'
      if (worn() === id) li.classList.add('on')
      if (id && !charmWon(id)) {
        li.classList.add('locked')
        li.title = `Beat ${c.from} to win it`
        return li
      }
      li.tabIndex = 0
      li.onclick = (e) => {
        e.stopPropagation()
        save.charm = id
        keep()
        showTitle(line)
      }
      return li
    }),
  )
  words()
  $('title').classList.remove('gone')
}
showTitle()

// where a zone on the player's screen is, in the camera's own space, at a depth
function zonePoint(z, depth = 0.45) {
  const hh = depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  const hw = hh * camera.aspect
  return V(z.x * Math.min(hw, hh * 1.6) * 0.75, z.y * hh * 0.75 - 0.02, -depth)
}

const _w = new THREE.Vector3()
function raiseDust(dt) {
  const b = bout
  // he goes down: a cloud where his hips meet the ground
  if (them && b.them.down && !dusted.them) {
    them.bones.Hips.getWorldPosition(_w)
    if (_w.y < 0.45) {
      dust.puff(_w, { count: 16, spread: 0.6, size: 0.6, rise: 0.5, life: 2, alpha: 0.62 })
      dusted.them = true
    }
  }
  if (!b.them.down) dusted.them = false
  // you go down: the ground comes up and the dust with it
  if (b.you.down && !dusted.you && camera.position.y < 0.9) {
    dust.puff(_w.set(camera.position.x, 0, camera.position.z - 0.7), { count: 10, spread: 0.45, size: 0.45, rise: 0.25, life: 1.6, alpha: 0.45 })
    dusted.you = true
  }
  if (!b.you.down) dusted.you = false
  // his feet kick up a little sand as he steps in or out
  if (them && b.phase === 'fight' && b.them.move && !b.them.down) {
    dusted.stepT -= dt
    if (dusted.stepT <= 0) {
      dusted.foot ^= 1
      const foot = them.bones[dusted.foot ? 'LeftFoot' : 'RightFoot']
      if (foot) dust.puff(foot.getWorldPosition(_w), { count: 2, spread: 0.08, size: 0.16, rise: 0.06, life: 0.9, alpha: 0.22 })
      dusted.stepT = 0.32
    }
  }
}

function poseThem(dt) {
  const b = bout
  const s = b.them
  const w = them.want
  const local = (p) => them.group.worldToLocal(p.clone())
  const S = (x, y, z) => V(x, y, z).multiplyScalar(them.size)
  // covering up against a flurry: lower, leaning in, both hands up by the face
  const cover = s.cover > 0 ? 1 : 0
  w.crouch += (0.06 + (1 - s.footing) * 0.08 + cover * 0.08 - w.crouch) * Math.min(1, dt * (cover ? 10 : 3))
  w.lean += (0.06 + cover * 0.1 - w.lean) * Math.min(1, dt * (cover ? 10 : 3))
  w.sway = s.footing < 0.35 ? Math.sin(b.t * 3) * (0.35 - s.footing) * 3 : 0
  w.down = s.down ? 1 : 0
  // the open hand guards what it was told to
  const guard = { head: S(0.1, 1.56, 0.34), body: S(0.04, 1.12, 0.34), hook: S(0.24, 1.6, 0.24) }[s.guard]
  w.lead.copy(s.open > 0 ? S(0.18, 1.2, 0.25) : cover ? S(0.03, 1.6, 0.3) : guard)
  w.twist = 0.18
  w.fast = false
  const p = s.punch
  if (!p) w.spear.copy(cover ? S(-0.08, 1.58, 0.2) : S(-0.15, 1.5, 0.12))
  else if (p.stage === 'wind') {
    // three different draws, so a watching fighter can tell them apart:
    // straight back by the ear for the head, wide out to the side for the hook, down by the hip for the body
    const k = Math.min(1, p.t / p.wind)
    const e = 1 - (1 - k) * (1 - k)
    const back = { head: S(-0.2, 1.66, -0.28), hook: S(-0.56, 1.42, -0.06), body: S(-0.26, 1.0, -0.14) }[p.target]
    w.spear.copy(S(-0.15, 1.5, 0.12)).lerp(back, e)
    w.twist = 0.18 + (p.target === 'hook' ? 0.2 : 0.38) * e
    if (p.target === 'body') {
      w.crouch = 0.06 + 0.14 * e
      w.lean = 0.06 + 0.12 * e
    } else if (p.target === 'head') w.lean = 0.06 - 0.08 * e
  } else if (p.stage === 'go') {
    const at = eyes.localToWorld(zonePoint(ZONES[p.target], 0.12))
    const k = Math.min(1, p.t / p.go)
    const from = p.target === 'hook' ? S(-0.5, 1.5, 0.1) : S(-0.2, 1.45, 0.12)
    const to = local(at)
    const mid = from.clone().lerp(to, k)
    if (p.target === 'hook') mid.x -= Math.sin(k * Math.PI) * 0.25
    w.spear.copy(mid)
    w.twist = 0.5 - 0.7 * k
    w.fast = true
    w.lean = 0.15
  } else {
    w.spear.lerp(S(-0.15, 1.5, 0.12), 0.2)
    w.twist = -0.1
  }
}

function poseHands(dt) {
  const b = bout
  const hp = zonePoint(b.you.hand, 0.5)
  handKick = Math.max(0, handKick - dt * 5)
  openHand.position.copy(hp).add(V(0, -0.03, handKick * -0.1))
  openHand.rotation.set(0.1, 0.25 - b.you.hand.x * 0.2, 0.15)
  // the fist: held at the side of the jaw, thrown at what the open hand points to
  const rest = V(0.2, -0.21, -0.52)
  const p = b.you.punch
  let at = rest.clone()
  if (p && them) {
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
}
function drawHud() {
  const b = bout
  hud.their.style.transform = `scaleX(${b.them.footing})`
  hud.your.style.transform = `scaleX(${b.you.footing})`
  hud.breath.style.transform = `scaleX(${b.you.breath})`
  hud.clock.textContent = Math.ceil(b.clock)
  hud.pipsYou.textContent = '●'.repeat(b.you.rounds) + '○'.repeat(2 - b.you.rounds)
  hud.pipsThem.textContent = '●'.repeat(b.them.rounds) + '○'.repeat(2 - b.them.rounds)
}

// ---------- the loop ----------

let last = performance.now()
let beat = 0
function frame(now) {
  requestAnimationFrame(frame)
  const raw = (now - last) / 1000
  const dt = Math.min(0.05, raw)
  last = now
  if (started && raw < 0.5) watchSpeed(raw)
  const t = now / 1000
  if (paused) return
  const still = hitStop > 0
  hitStop = Math.max(0, hitStop - dt)

  if (started) {
    step(bout, (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0))
    lean(bout, (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0))
    tick(bout, still ? 0 : dt)
    for (const e of bout.events) react(e)
  }
  if (them) {
    them.group.position.set(0, 0, -bout.dist)
    poseThem(still ? 0 : dt)
    them.update(still ? 0 : dt, t)
  }
  poseHands(dt)
  arms?.update(openHand.position, fist.position)
  sound.drums()
  sound.setHeat(1 - Math.min(bout.you.footing, bout.them.footing))
  beat = sound.beatPhase()
  ring.update(t, dt, beat)
  crowd?.update(t, dt, beat)
  raiseDust(still ? 0 : dt)
  dust.update(still ? 0 : dt)
  const p = bout.them.punch
  if (glint) glint.emissiveIntensity = p && p.stage === 'wind' ? Math.min(1, p.t / p.wind) * 0.9 : Math.max(0, glint.emissiveIntensity - dt * 4)

  // the player's eyes: a little bob, a shake when hit, a fall when down
  shake = Math.max(0, shake - dt * 3)
  flash = Math.max(0, flash - dt * 2.2)
  const down = bout.you.down ? 1 : 0
  camera.position.set((Math.random() - 0.5) * shake * 0.05, 1.62 + Math.sin(t * 5.2) * 0.008 - down * 1.0, 0.42 + (Math.random() - 0.5) * shake * 0.03)
  camera.rotation.set(-0.08 + down * 0.5, 0, down * 0.3)
  eyes.position.copy(camera.position)
  eyes.rotation.copy(camera.rotation)
  eyes.updateMatrixWorld()
  // a slip: the head goes over and a little down, and tips the way it goes
  const l = bout.you.lean
  camera.position.x += l * 0.2
  camera.position.y -= Math.abs(l) * 0.05
  camera.rotation.z -= l * 0.09
  if (messageT > 0) {
    messageT -= dt
    if (messageT <= 0) $('msg').classList.remove('show')
  }
  void message
  drawHud()
  grade.uniforms.time.value = t % 100
  grade.uniforms.hurt.value = flash
  composer.render()
}
requestAnimationFrame(frame)

platform.start({
  onPause: (on) => {
    paused = on
    keys.clear()
    hush()
  },
  onMute: (on) => {
    hostMuted = on
    hush()
  },
}).then(() => {
  // anything earned before the page was reached goes up now
  for (const [id, state] of Object.entries(save.feats)) if (state === 1) earn(id)
  if (save.wins > 0) platform.postWins(save.wins)
})

if (import.meta.env.DEV) Object.assign(window, { bout: () => bout, fighter: () => them, crowd: () => crowd, react, camera, scene, renderer })
