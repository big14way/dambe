// A fighter: a MakeHuman body (tools/make-fighters.py) on the Mixamo rig, posed bone by bone each frame
// from a few numbers (crouch, lean, twist, where each hand should be). Falls and getting up are Mixamo moves
// fitted to the body (retarget.js). The cord round the striking arm, the wrapper and the charms are made here.
//
// Local frame: the fighter stands on y = 0 and faces +z. Their right hand is on -x.

import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js'
import { retargetClip } from './retarget.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const Q = () => new THREE.Quaternion()
const UP = V(0, 1, 0)

export const BODIES = ['sani', 'bala', 'audu', 'tanko', 'garba', 'danjuma']

// Twisted cord: diagonal bands with a little shading in each.
// Cord wound round and round: sixteen turns to a tile, each a twisted strand, laid as a helix so the
// tile wraps without a seam. Drawn twice: in colour, and in grey for the relief of the turns.
function cordTextures() {
  const S = 256
  const turns = 16
  const h = S / turns
  const draw = (grey) => {
    const c = document.createElement('canvas')
    c.width = c.height = S
    const g = c.getContext('2d')
    let seed = 7
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    g.setTransform(1, h / S, 0, 1, 0, 0) // each turn climbs one turn's width across the tile
    for (let k = -2; k <= turns + 1; k++) {
      const y = k * h
      const grad = g.createLinearGradient(0, y, 0, y + h)
      const tone = 0.9 + r() * 0.2
      const col = (l) => (grey ? `rgb(${l * 255 | 0},${l * 255 | 0},${l * 255 | 0})` : `rgb(${Math.min(255, 217 * l * tone) | 0},${Math.min(255, 195 * l * tone) | 0},${Math.min(255, 154 * l * tone) | 0})`)
      grad.addColorStop(0, col(grey ? 0 : 0.42))
      grad.addColorStop(0.22, col(grey ? 0.6 : 0.78))
      grad.addColorStop(0.5, col(1))
      grad.addColorStop(0.78, col(grey ? 0.6 : 0.78))
      grad.addColorStop(1, col(grey ? 0 : 0.42))
      g.fillStyle = grad
      g.fillRect(-S, y, S * 3, h)
      // the twist of the strands
      g.strokeStyle = grey ? 'rgba(0,0,0,0.35)' : 'rgba(70,52,30,0.3)'
      g.lineWidth = 1.5
      for (let x = -S; x < S * 2; x += 6) {
        g.beginPath()
        g.moveTo(x, y + 2)
        g.lineTo(x + 5, y + h - 2)
        g.stroke()
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (!grey) {
      const img = g.getImageData(0, 0, S, S)
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (r() - 0.5) * 18
        img.data[i] += n
        img.data[i + 1] += n
        img.data[i + 2] += n * 0.8
      }
      g.putImageData(img, 0, 0)
    }
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1, 2)
    t.anisotropy = 4
    if (!grey) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  return { map: draw(false), bump: draw(true) }
}

// Woven wrapper cloth: bands of colour crossed with fine threads.
function clothTexture(a, b, c) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d')
  const bands = [a, a, b, a, c, a, b]
  for (let i = 0; i < 128; i++) {
    g.fillStyle = bands[Math.floor(i / 9) % bands.length]
    g.fillRect(i, 0, 1, 128)
  }
  g.globalAlpha = 0.18
  for (let j = 0; j < 128; j += 2) {
    g.fillStyle = j % 4 ? '#000' : '#fff'
    g.fillRect(0, j, 128, 1)
  }
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function cordMaterial() {
  const t = cordTextures()
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 2.5, roughness: 0.88 })
}

// a ball of wound cord: its poles to the sides, so the turns run across the knuckles and not round a point
function cordBall(r) {
  return new THREE.SphereGeometry(r, 24, 16).rotateX(Math.PI / 2)
}

// Two-bone reach: where the elbow (or knee) goes for a hand (or foot) at `end`.
export function bend(root, end, a, b, pole, out = V()) {
  const dir = end.clone().sub(root)
  let d = dir.length()
  d = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-3, d))
  dir.normalize()
  const x = Math.max(-a, Math.min(a, (a * a - b * b + d * d) / (2 * d)))
  const h = Math.sqrt(Math.max(0, a * a - x * x))
  const side = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize()
  return out.copy(root).addScaledVector(dir, x).addScaledVector(side, h)
}

// ---------- loading ----------

let gltf = null
/** one loader for every model; Draco's decoder ships with three and is found by the bundler */
export function gltfLoader() {
  if (!gltf) {
    gltf = new GLTFLoader()
    gltf.setDRACOLoader(new DRACOLoader())
  }
  return gltf
}

let loading = null
const fetched = new Map() // each fighter's body, fetched once
/** one fighter's body, fetched once and kept in A.models */
export function loadBody(A, name) {
  if (!fetched.has(name)) fetched.set(name, gltfLoader().loadAsync(`models/fighters/${name}.glb`).then((g) => (A.models[name] = g.scene)))
  return fetched.get(name)
}
/** what the first bout needs: the first man's body, the two skins, the falls and your arms. The other men's
 *  bodies come later (loadBody), so the Fight button does not wait for all six. */
export function loadFighters(first = BODIES[0]) {
  if (loading) return loading
  const tex = new THREE.TextureLoader()
  const skin = (n) =>
    tex.loadAsync(`models/skin/${n}.webp`).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace
      t.flipY = false
      t.anisotropy = 4
      return t
    })
  const A = { models: {}, skins: {}, hurt: null, arms: null, fitted: new Map() }
  const loader = gltfLoader()
  loading = Promise.all([
    loadBody(A, first),
    skin('young').then((t) => (A.skins.young = t)),
    skin('middleage').then((t) => (A.skins.middleage = t)),
    loader.loadAsync('models/anim/hurt-1.glb').then((g) => (A.hurt = g), () => null),
    loader.loadAsync('models/fighters/arms.glb').then((g) => (A.arms = g.scene), () => null),
  ]).then(() => A)
  return loading
}

// a fall fitted to one body, made once and kept
function move(A, body, name) {
  if (!A.hurt) return null
  const key = body + ':' + name
  if (!A.fitted.has(key)) {
    const raw = A.hurt.animations.find((a) => a.name === name)
    A.fitted.set(key, raw ? retargetClip(raw, A.hurt.scene, A.models[body]) : null)
  }
  return A.fitted.get(key)
}

// ---------- posing helpers, all in world space ----------

const _a = V()
const _b = V()
const _q = Q()
const _pq = Q()
function turnWorld(bone, q) {
  bone.getWorldQuaternion(_q)
  bone.parent.getWorldQuaternion(_pq)
  bone.quaternion.copy(_pq.invert().multiply(q.clone().multiply(_q)))
  bone.updateMatrixWorld(true)
}
/** turn `bone` so the line to `child` points along `dir` (blend w) */
function aim(bone, child, dir, w = 1) {
  bone.getWorldPosition(_a)
  child.getWorldPosition(_b)
  const cur = _b.sub(_a).normalize()
  const q = Q().setFromUnitVectors(cur, dir.clone().normalize())
  if (w < 1) q.slerp(Q(), 1 - w)
  turnWorld(bone, q)
}
const at = (o) => o.getWorldPosition(V())
/** an arm (or leg) reaching for `target`, the elbow (or knee) bent toward `pole`; world space, matrices current */
export function reachLimb(upper, lower, end, target, pole, w = 1) {
  const sh = at(upper)
  const elbow = bend(sh, target, sh.distanceTo(at(lower)), at(lower).distanceTo(at(end)), pole.clone().normalize())
  aim(upper, lower, elbow.sub(sh), w)
  aim(lower, end, target.clone().sub(at(lower)), w)
}

// ---------- the fighter ----------

export function makeFighter(look, A) {
  const body = look.body ?? 'sani'
  const model = skeletonClone(A.models[body])
  const group = new THREE.Group()
  const holder = new THREE.Group()
  holder.add(model)
  group.add(holder)
  group.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(model, true)
  holder.scale.setScalar((look.height ?? 1.78) / (box.max.y - box.min.y))
  group.updateMatrixWorld(true)

  const skin = new THREE.MeshPhysicalMaterial({
    map: A.skins[look.skin ?? 'young'],
    color: look.tint ?? '#ffffff',
    roughness: 0.5,
    clearcoat: 0.3, // sweat
    clearcoatRoughness: 0.4,
    sheen: 0.35,
    sheenColor: new THREE.Color('#ff9a70'),
    sheenRoughness: 0.6,
  })
  model.traverse((o) => {
    if (o.isMesh) {
      o.material = skin
      o.castShadow = true
      o.receiveShadow = true
      o.frustumCulled = false
    }
  })
  const bone = {}
  const rest = []
  model.traverse((o) => {
    if (!o.isBone) return
    bone[o.name.replace(/^mixamorig:?/, '')] = o
    rest.push([o, o.quaternion.clone(), o.position.clone()])
  })
  const B = bone

  // eyes, where the eyeball helpers were
  const white = new THREE.MeshStandardMaterial({ color: '#e8dfd2', roughness: 0.25 })
  const iris = new THREE.MeshStandardMaterial({ color: '#1a0f08', roughness: 0.2 })
  for (const n of ['eye_l', 'eye_r']) {
    const e = model.getObjectByName(n)
    if (!e) continue
    const fwd = V(0, 0, 1).applyQuaternion(e.getWorldQuaternion(Q()).invert())
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 12), white)
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.46, 18), iris)
    dot.position.copy(fwd).multiplyScalar(0.9)
    dot.quaternion.setFromUnitVectors(V(0, 0, 1), fwd)
    e.add(ball, dot)
  }

  // the bound arm: cord from elbow to wrist, and the fist wrapped into a hard ball
  const cord = cordMaterial()
  const cloth = new THREE.MeshStandardMaterial({ map: clothTexture(...(look.cloth ?? ['#e9e1cf', '#203a78', '#b23a2a'])), roughness: 0.95, side: THREE.DoubleSide })
  const leather = new THREE.MeshStandardMaterial({ color: '#3d2412', roughness: 0.75 })
  const lay = (mesh, from, to, parent) => {
    const d = to.clone().sub(from)
    mesh.position.copy(from).addScaledVector(d, 0.5)
    mesh.quaternion.setFromUnitVectors(UP, d.clone().normalize())
    mesh.castShadow = true
    group.add(mesh)
    group.updateMatrixWorld(true)
    parent.attach(mesh)
  }
  const elbowR = at(B.RightForeArm)
  const wristR = at(B.RightHand)
  const foreLen = elbowR.distanceTo(wristR)
  lay(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, foreLen * 1.02, 18, 1, true), cord), elbowR.clone().lerp(wristR, 0.04), wristR.clone().lerp(elbowR, -0.03), B.RightForeArm)
  const knuckle = at(B.RightHandMiddle1)
  const fistAt = wristR.clone().lerp(knuckle, 0.75)
  const fist = new THREE.Mesh(cordBall(0.058), cord)
  fist.scale.set(1, 1.15, 0.95)
  lay(fist, fistAt.clone().lerp(wristR, 0.02), fistAt.clone().lerp(knuckle, 0.02), B.RightHand) // seams along the arm
  // charms in leather on a cord round the striking arm
  const shR = at(B.RightArm)
  const armMid = shR.clone().lerp(elbowR, 0.42)
  const charmCord = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.006, 6, 20), leather)
  lay(charmCord, armMid.clone(), armMid.clone().add(shR.clone().sub(elbowR).normalize().multiplyScalar(0.01)), B.RightArm)
  charmCord.rotateX(Math.PI / 2)
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.03, 0.02), leather)
    const a = i * 2.1 + 0.8
    c.position.copy(armMid).add(V(Math.cos(a) * 0.055, -0.005, Math.sin(a) * 0.055))
    group.add(c)
    group.updateMatrixWorld(true)
    B.RightArm.attach(c)
  }
  // the wrapper round the hips
  const hips0 = at(B.Hips)
  const thighL = at(B.LeftUpLeg)
  const wide = Math.abs(thighL.x) + 0.075
  const wrapGeo = new THREE.CylinderGeometry(wide, wide * 1.16, 0.25, 56, 8, true)
  {
    const p = wrapGeo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i))
      const fold = 1 + Math.sin(a * 9) * 0.03 * (0.5 - p.getY(i) / 0.25)
      p.setX(i, p.getX(i) * fold * 1.04)
      p.setZ(i, p.getZ(i) * fold * 0.8)
    }
    wrapGeo.computeVertexNormals()
  }
  const wrap = new THREE.Mesh(wrapGeo, cloth)
  wrap.position.copy(hips0).add(V(0, -0.06, 0.0))
  wrap.castShadow = true
  group.add(wrap)
  group.updateMatrixWorld(true)
  B.Hips.attach(wrap)
  // the wrapper is cloth: tight at the waist, and below it the cloth is pushed out by the thighs and swings with them
  const wrapRest = Float32Array.from(wrapGeo.attributes.position.array)
  // how thick each thigh is from hip to knee (8 steps), read once from this man's own body
  let bodyMesh = null
  model.traverse((o) => o.isSkinnedMesh && (!bodyMesh || o.geometry.attributes.position.count > bodyMesh.geometry.attributes.position.count) && (bodyMesh = o))
  function thickness(S, O) {
    const hip = at(B[S + 'UpLeg'])
    const knee = at(B[S + 'Leg'])
    const other = at(B[O + 'UpLeg'])
    const mid = hip.clone().add(other).multiplyScalar(0.5)
    const side = hip.clone().sub(other).normalize()
    const ax = knee.clone().sub(hip)
    const L = ax.length()
    ax.divideScalar(L)
    const bins = Array.from({ length: 8 }, () => [])
    const pos = bodyMesh.geometry.attributes.position
    const v = V()
    const c = V()
    for (let i = 0; i < pos.count; i++) {
      bodyMesh.getVertexPosition(i, v)
      bodyMesh.localToWorld(v)
      if (c.copy(v).sub(mid).dot(side) < 0.01) continue
      const u = c.copy(v).sub(hip).dot(ax) / L
      if (u < 0 || u >= 1) continue
      const d = v.distanceTo(c.copy(hip).addScaledVector(ax, u * L))
      if (d < 0.2) bins[Math.floor(u * 8)].push(d)
    }
    return bins.map((b) => (b.sort((x, y) => x - y), b.length ? b[Math.floor(b.length * 0.95)] : 0.09))
  }
  const thighR = bodyMesh ? [thickness('Left', 'Right'), thickness('Right', 'Left')] : null
  const radiusAt = (prof, u) => {
    const f = Math.min(7, Math.max(0, u * 8 - 0.5))
    const i = Math.floor(f)
    return prof[i] + (prof[Math.min(7, i + 1)] - prof[i]) * (f - i)
  }
  const _w = V()
  const _c = V()
  const _ax = V()
  function drape() {
    if (!thighR) return
    const pos = wrapGeo.attributes.position
    const legs = [
      [at(B.LeftUpLeg), at(B.LeftLeg)],
      [at(B.RightUpLeg), at(B.RightLeg)],
    ]
    for (let i = 0; i < pos.count; i++) {
      _w.fromArray(wrapRest, i * 3)
      const low = Math.min(1, Math.max(0, (0.125 - _w.y) / 0.25)) // 0 at the waistband, 1 at the hem
      if (low < 0.05) {
        pos.setXYZ(i, _w.x, _w.y, _w.z)
        continue
      }
      const give = Math.min(1, (low - 0.05) / 0.25) // the waistband holds; from a quarter of the way down the cloth gives fully
      wrap.localToWorld(_w)
      for (let leg = 0; leg < 2; leg++) {
        const [hip, knee] = legs[leg]
        _ax.copy(knee).sub(hip)
        const L = _ax.length()
        _ax.divideScalar(L)
        const u = Math.min(1, Math.max(0, _c.copy(_w).sub(hip).dot(_ax) / L))
        _c.copy(hip).addScaledVector(_ax, u * L) // nearest point on the thigh
        const r = radiusAt(thighR[leg], u) + 0.012
        const d = _w.distanceTo(_c)
        if (d < r && d > 1e-4) _w.sub(_c).multiplyScalar(1 + (r / d - 1) * give).add(_c)
      }
      wrap.worldToLocal(_w)
      pos.setXYZ(i, _w.x, _w.y, _w.z)
    }
    pos.needsUpdate = true
    wrapGeo.computeVertexNormals()
    wrapGeo.computeBoundingSphere()
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), cloth)
  knot.scale.set(1.3, 0.8, 0.8)
  knot.position.copy(hips0).add(V(0.06, 0.05, wide * 0.8))
  group.add(knot)
  group.updateMatrixWorld(true)
  B.Hips.attach(knot)

  // rest facts, in the group's own space (the group is never turned or scaled)
  const restHips = at(B.Hips).sub(group.position)
  const footRest = { L: at(B.LeftFoot), R: at(B.RightFoot) }
  const toeDir = { L: at(B.LeftToeBase).sub(footRest.L).normalize(), R: at(B.RightToeBase).sub(footRest.R).normalize() }
  const len = (a, b) => at(a).distanceTo(at(b))
  const ARM = { L: [len(B.LeftArm, B.LeftForeArm), len(B.LeftForeArm, B.LeftHand)], R: [len(B.RightArm, B.RightForeArm), len(B.RightForeArm, B.RightHand)] }
  const LEG = { L: [len(B.LeftUpLeg, B.LeftLeg), len(B.LeftLeg, B.LeftFoot)], R: [len(B.RightUpLeg, B.RightLeg), len(B.RightLeg, B.RightFoot)] }
  const headRestQ = B.Head.getWorldQuaternion(Q())
  const size = (look.height ?? 1.78) / 1.78

  // the falls: knocked down, then up again. Each clip is read straight from its tracks at our own time
  // (a mixer writes only values that change, and every frame here starts from the standing pose).
  const sampler = (c) => {
    if (!c) return null
    const parts = []
    for (const tr of c.tracks) {
      const [node, prop] = tr.name.split('.')
      const b = model.getObjectByName(node)
      if (!b) continue
      const n = tr.getValueSize()
      const Interp = prop === 'quaternion' ? THREE.QuaternionLinearInterpolant : THREE.LinearInterpolant
      parts.push({ b, quat: prop === 'quaternion', it: new Interp(tr.times, tr.values, n, new Float32Array(n)) })
    }
    return {
      duration: c.duration,
      at(t) {
        for (const p of parts) {
          const v = p.it.evaluate(Math.min(t, c.duration))
          if (p.quat) p.b.quaternion.fromArray(v)
          else p.b.position.fromArray(v)
        }
      },
    }
  }
  const falls = { fall: sampler(move(A, body, 'knockedDown')), rise: sampler(move(A, body, 'gettingUp')) }
  let clip = null // which fall is playing
  let clipT = 0
  let clipW = 0
  const RISE = 1.4 // seconds to get up: the next round starts 1.6 s after the fall

  // pose: what the picture follows, eased toward `want` each frame
  const want = {
    crouch: 0.06,
    lean: 0.06,
    twist: 0.18,
    lead: V(0.1, 1.45, 0.32).multiplyScalar(size), // open hand, left
    spear: V(-0.15, 1.5, 0.12).multiplyScalar(size), // bound fist, right, held back by the ear
    snap: V(), // where a blow pushes the head and chest
    down: 0, // 0 standing, 1 on the ground
    sway: 0,
  }
  const cur = { ...want, lead: want.lead.clone(), spear: want.spear.clone(), snap: V() }
  const J = { head: V(), chest: V(), lead: V(), spear: V(), hips: V() }
  let t0 = 0
  const toLocal = (p) => p.sub(group.position)
  const toWorld = (p) => p.clone().add(group.position)
  const saved = rest.map(() => [Q(), V()])

  function standPose(t) {
    for (const [b, q, p] of rest) {
      b.quaternion.copy(q)
      b.position.copy(p)
    }
    group.updateMatrixWorld(true)
    const tw = cur.twist
    const bob = Math.sin(t * 5.2) * 0.012
    // hips: knees bent, a bob, a sway when the legs go
    const hipW = toWorld(restHips.clone().add(V(cur.sway * 0.05, -0.07 * size - cur.crouch * 0.35 + bob, -0.02)))
    B.Hips.position.copy(B.Hips.parent.worldToLocal(hipW))
    B.Hips.updateMatrixWorld(true)
    turnWorld(B.Hips, Q().setFromAxisAngle(UP, -0.4 * tw))
    // the trunk: lean forward, turn the right shoulder back by `twist`, give to a blow
    const snap = cur.snap
    for (const n of ['Spine', 'Spine1', 'Spine2']) {
      const q = Q().setFromEuler(new THREE.Euler(cur.lean * 0.26 - snap.z * 0.5, -0.2 * tw, snap.x * 0.4 - cur.sway * 0.04, 'YXZ'))
      turnWorld(B[n], q)
    }
    // the head: looks at the other man, thrown back or aside by a blow
    const eye = toWorld(V(0, 1.62, 3))
    const headW = at(B.Head)
    const now = B.Head.getWorldQuaternion(Q())
    const fwd = V(0, 0, 1).applyQuaternion(now.clone().multiply(headRestQ.clone().invert()))
    const look = Q().setFromUnitVectors(fwd, eye.sub(headW).normalize()).slerp(Q(), 0.3)
    turnWorld(B.Head, look)
    turnWorld(B.Neck, Q().setFromEuler(new THREE.Euler(snap.z * 2.2, 0, -snap.x * 2.2)))
    // arms
    for (const side of ['L', 'R']) {
      const S = side === 'L' ? 'Left' : 'Right'
      const target = toWorld(side === 'L' ? cur.lead : cur.spear)
      const sh = at(B[S + 'Arm'])
      // elbows drop: down and a little out for a hand held high, back for a hand held low
      const high = Math.max(0, Math.min(1, (target.y - sh.y) / 0.15 + 0.5))
      const pole = side === 'L' ? V(0.55, -1, -0.35) : V(-0.5, -0.25, -1).lerp(V(-0.4, -1, 0.35), high)
      const elbow = bend(sh, target, ARM[side][0], ARM[side][1], pole.normalize())
      aim(B[S + 'Arm'], B[S + 'ForeArm'], elbow.clone().sub(sh))
      const el = at(B[S + 'ForeArm'])
      aim(B[S + 'ForeArm'], B[S + 'Hand'], target.clone().sub(el))
      const fore = at(B[S + 'Hand']).sub(el).normalize()
      // the open hand stands up, palm out; the fist runs on from the forearm
      if (side === 'L') aim(B.LeftHand, B.LeftHandMiddle1, fore.clone().lerp(UP, 0.6))
      else aim(B.RightHand, B.RightHandMiddle1, fore)
    }
    // legs: feet planted in a stance, left foot forward
    for (const side of ['L', 'R']) {
      const S = side === 'L' ? 'Left' : 'Right'
      const foot = toWorld(side === 'L' ? V(0.13, 0, 0.16) : V(-0.14, 0, -0.2)).add(V(0, footRest[side].y, 0))
      const hip = at(B[S + 'UpLeg'])
      const knee = bend(hip, foot, LEG[side][0], LEG[side][1], V(side === 'L' ? 0.15 : -0.15, 0, 1).normalize())
      aim(B[S + 'UpLeg'], B[S + 'Leg'], knee.clone().sub(hip))
      const kn = at(B[S + 'Leg'])
      aim(B[S + 'Leg'], B[S + 'Foot'], foot.clone().sub(kn))
      aim(B[S + 'Foot'], B[S + 'ToeBase'], toeDir[side].clone().applyAxisAngle(UP, side === 'L' ? -0.25 : -0.5))
    }
  }

  function update(dt, t) {
    t0 = t
    const k = (rate) => 1 - Math.exp(-rate * dt)
    for (const key of ['crouch', 'lean', 'twist', 'sway']) cur[key] += (want[key] - cur[key]) * k(10)
    cur.lead.lerp(want.lead, k(18))
    cur.spear.lerp(want.spear, k(want.fast ? 40 : 14))
    cur.snap.lerp(want.snap, k(12))
    want.snap.multiplyScalar(Math.exp(-6 * dt))

    // falls: knocked down when `down` comes, up again when it goes
    if (want.down && clip !== 'fall' && falls.fall) {
      clip = 'fall'
      clipT = 0
    } else if (!want.down && clip === 'fall') {
      clip = falls.rise ? 'rise' : null
      clipT = 0
    }
    const rate = clip === 'rise' ? falls.rise.duration / RISE : 1
    clipT += dt * rate
    if (clip === 'rise' && clipT >= falls.rise.duration) clip = null
    clipW += ((clip ? 1 : 0) - clipW) * k(clip ? 14 : 6)

    standPose(t)
    if (clipW > 0.001 && (clip || falls.rise)) {
      rest.forEach(([b], i) => {
        saved[i][0].copy(b.quaternion)
        saved[i][1].copy(b.position)
      })
      ;(clip ? falls[clip] : falls.rise).at(clip ? clipT : falls.rise.duration)
      rest.forEach(([b], i) => {
        _q.copy(b.quaternion)
        b.quaternion.copy(saved[i][0]).slerp(_q, clipW)
        _a.copy(b.position)
        b.position.copy(saved[i][1]).lerp(_a, clipW)
      })
      group.updateMatrixWorld(true)
    }

    group.updateMatrixWorld(true)
    drape()

    toLocal(J.head.copy(at(B.Head)).add(V(0, 0.08, 0)))
    toLocal(J.chest.copy(at(B.Spine2)))
    toLocal(J.lead.copy(at(B.LeftHand)))
    toLocal(J.spear.copy(at(B.RightHand)))
    toLocal(J.hips.copy(at(B.Hips)))
  }

  return { group, want, cur, joints: J, update, time: () => t0, size, materials: { skin, cord, cloth }, fist, bones: B, clipState: () => [clip, clipT, clipW] }
}

// ---------- the player's own arms, seen from behind the eyes ----------

/** forearms and hands parented to the camera; each frame they reach for where the open hand and the fist should be
 *  (camera space). The open hand turns its palm to the other man; the right hand closes inside a wrapped fist. */
export function makeArms(A, camera) {
  if (!A.arms) return null
  const model = skeletonClone(A.arms)
  const holder = new THREE.Group()
  holder.add(model)
  holder.rotation.y = Math.PI // the body faces +z; the camera looks along -z
  camera.add(holder)
  model.scale.setScalar(0.82) // made at full size (about 1.8 m); a little smaller reads better this close
  const skin = new THREE.MeshPhysicalMaterial({ map: A.skins.young, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.45, sheen: 0.3, sheenColor: new THREE.Color('#ff9a70') })
  model.traverse((o) => {
    if (o.isMesh) {
      o.material = skin
      o.frustumCulled = false
      o.castShadow = false
    }
  })
  const B = {}
  model.traverse((o) => o.isBone && (B[o.name.replace(/^mixamorig:?/, '')] = o))
  // shoulders a little below and behind the eyes
  holder.updateMatrixWorld(true)
  const shY = (at(B.LeftArm).y + at(B.RightArm).y) / 2 - camera.getWorldPosition(V()).y
  holder.position.set(0, -shY - 0.25, -0.14) // a view model: the shoulders sit forward of the eyes, where no one sees them, so the elbows stay bent
  holder.updateMatrixWorld(true)

  // the striking arm bound in cord, the hand wrapped into a ball
  const cord = cordMaterial()
  const attachTo = (mesh, from, to, parent) => {
    const d = to.clone().sub(from)
    mesh.position.copy(from).addScaledVector(d, 0.5)
    mesh.quaternion.setFromUnitVectors(UP, d.clone().normalize())
    camera.parent.add(mesh)
    mesh.updateMatrixWorld(true)
    parent.attach(mesh)
  }
  const el = at(B.RightForeArm)
  const wr = at(B.RightHand)
  attachTo(new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.046, el.distanceTo(wr) * 1.02, 18, 1, true), cord), el.clone().lerp(wr, 0.05), wr.clone().lerp(el, -0.04), B.RightForeArm)
  const kn = at(B.RightHandMiddle1)
  const fist = new THREE.Mesh(cordBall(0.056), cord)
  fist.scale.set(1.05, 1.2, 0.9)
  const fc = wr.clone().lerp(kn, 0.8)
  attachTo(fist, fc.clone().lerp(wr, 0.02), fc.clone().lerp(kn, 0.02), B.RightHand) // the wrapping's seams run along the arm

  const fingers = (side) => ['Index', 'Middle', 'Ring', 'Pinky'].map((f) => [1, 2, 3].map((k) => B[side + 'Hand' + f + k]).filter(Boolean))
  // inside the wrapping the fingers are folded small, so none shows through
  for (const f of ['Index1', 'Middle1', 'Ring1', 'Pinky1', 'Thumb1']) B['RightHand' + f]?.scale.setScalar(0.55)
  const rest = []
  model.traverse((o) => o.isBone && rest.push([o, o.quaternion.clone()]))
  const camDir = (x, y, z) => V(x, y, z).transformDirection(camera.matrixWorld)

  /** lead, fist: where the open hand's palm and the fist's centre should be, in camera space */
  function update(lead, fistAt) {
    for (const [b, q] of rest) b.quaternion.copy(q)
    camera.updateMatrixWorld(true)
    holder.updateMatrixWorld(true)
    // the open hand: the wrist sits below the palm; elbow down and out to the left
    const wristL = camera.localToWorld(lead.clone().add(V(0.01, -0.075, 0.02)))
    reachLimb(B.LeftArm, B.LeftForeArm, B.LeftHand, wristL, camDir(-0.8, -1, 0.2))
    // fingers up and a little forward, palm turned to the other man
    aim(B.LeftHand, B.LeftHandMiddle1, camDir(0.08, 1, -0.35))
    const f = at(B.LeftHandMiddle1).sub(at(B.LeftHand)).normalize()
    const across = at(B.LeftHandIndex1).sub(at(B.LeftHandPinky1)).normalize()
    const palm = f.clone().cross(across).normalize()
    const want = camDir(0, 0, -1)
    want.addScaledVector(f, -want.dot(f)).normalize()
    palm.addScaledVector(f, -palm.dot(f)).normalize()
    turnWorld(B.LeftHand, Q().setFromUnitVectors(palm, want))
    // the fist: the forearm runs back from it, down and to the right
    const center = camera.localToWorld(fistAt.clone())
    const back = camDir(0.25, -0.45, 0.85)
    const wristR = center.clone().addScaledVector(back, 0.06)
    reachLimb(B.RightArm, B.RightForeArm, B.RightHand, wristR, camDir(1, -1, 0.3))
    aim(B.RightHand, B.RightHandMiddle1, center.clone().sub(at(B.RightHand)))
    // close the right hand inside its wrapping
    const acrossR = at(B.RightHandIndex1).sub(at(B.RightHandPinky1)).normalize()
    for (const chain of fingers('Right')) for (const b of chain) turnWorld(b, Q().setFromAxisAngle(acrossR, 1.2))
  }

  return { group: holder, update, skin, fist }
}
