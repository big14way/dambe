// The people round the ring: MakeHuman bodies in everyday clothes (one mesh and one texture each, so a
// person costs one draw call), standing in the part of the circle the fighter can see. They idle, talk
// with their hands, and jump and dance when a blow lands. Moves from Mixamo and Quaternius are fitted to
// each body (retarget.js), a few each frame so nothing stalls.

import * as THREE from 'three'
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js'
import { retargetClip } from './retarget.js'
import { gltfLoader, reachLimb } from './body.js'

const BODIES = ['m00', 'm02', 'm04', 'm06', 'm08', 'f01', 'f03', 'f05', 'f07', 'f09']
// mostly the white, cream and indigo of a babban riga, with deep greens, wine and ochre among them
const SHIRTS = ['#f2ede2', '#efe3c4', '#f2ede2', '#e9e2d0', '#1f3f88', '#2a3a6a', '#2f6a3a', '#7a1f2a', '#c88a2a', '#5a7ab8', '#a85a1c', '#3a2a5a', '#1a6a5a', '#d8c08a']
// caps: white or cream, a few dark; head-ties: strong colours
const CAPS = ['#f4efe4', '#efe6cf', '#f4efe4', '#2a2a4a', '#7a1f2a', '#e8dcc0']
const TIES = ['#d8901c', '#a82a24', '#2f8a44', '#6a2a7a', '#e05a8a', '#1f4fa8', '#f0c419', '#2a9ab0']
const HATTED = new Set(['m02']) // bodies that already wear a hat

// clothes (the bottom right of the texture) dyed one colour, keeping their folds, so each person looks to be
// in a kaftan
function dressed(base, colour, amount) {
  const m = base.clone()
  m.transparent = false
  m.alphaTest = 0.5
  m.depthWrite = true
  const tint = { value: new THREE.Color(colour) }
  const dye = { value: amount }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tint = tint
    sh.uniforms.dye = dye
    sh.fragmentShader = 'uniform vec3 tint;\nuniform float dye;\n' + sh.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      if (vMapUv.x > 0.5 && vMapUv.y < 0.5) {
        float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(diffuseColor.rgb, tint * (0.62 + sqrt(l) * 0.42), dye); // folds kept, prints faded
      }`,
    )
  }
  m.customProgramCacheKey = () => 'crowd-dye'
  return m
}

// the talking drum's lacing: leather thongs run lengthwise from head to head, close together, over dark wood
let laceMat = null
function lacing() {
  if (laceMat) return laceMat
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const g = c.getContext('2d')
  g.fillStyle = '#3a2414'
  g.fillRect(0, 0, 256, 64)
  const n = 40
  for (let k = 0; k < n; k++) {
    const x = (k * 256) / n
    const grad = g.createLinearGradient(x, 0, x + 4.4, 0)
    grad.addColorStop(0, '#6b4a2a')
    grad.addColorStop(0.5, '#c79d6a')
    grad.addColorStop(1, '#6b4a2a')
    g.fillStyle = grad
    g.fillRect(x, 0, 4.4, 64)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  laceMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })
  return laceMat
}

// a drum hung across the belly, its axis left to right: the talking drum is an hourglass laced in cord,
// the big drum a barrel. Returns the group and where its two heads are, in the group's space.
function makeDrum(big) {
  const g = new THREE.Group()
  const hide = new THREE.MeshStandardMaterial({ color: '#dcc596', roughness: 0.85, side: THREE.DoubleSide })
  const half = big ? 0.19 : 0.2
  const R = big ? 0.15 : 0.1
  let shell
  if (big) shell = new THREE.Mesh(new THREE.CylinderGeometry(R, R, half * 2, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#7a4422', roughness: 0.6, side: THREE.DoubleSide }))
  else {
    const prof = []
    for (let i = 0; i <= 14; i++) {
      const y = -half + (i / 14) * half * 2
      prof.push(new THREE.Vector2(0.05 + 0.05 * (y / half) ** 2, y))
    }
    shell = new THREE.Mesh(new THREE.LatheGeometry(prof, 22), lacing())
  }
  const heads = [half, -half].map((y) => {
    const h = new THREE.Mesh(new THREE.CircleGeometry(R, 24), hide)
    h.position.y = y
    h.rotation.x = y > 0 ? -Math.PI / 2 : Math.PI / 2
    return h
  })
  g.add(shell, ...heads)
  g.rotation.z = Math.PI / 2 // lay it on its side: +y becomes -x, the drummer's right
  g.traverse((m) => m.isMesh && (m.castShadow = true))
  return { g, half }
}

// an embroidered band for the caps: zigzag thread on a plain ground (white, so the cap's colour shows through)
let capTex = null
function capTexture() {
  if (capTex) return capTex
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 32
  const x = c.getContext('2d')
  x.fillStyle = '#fff'
  x.fillRect(0, 0, 128, 32)
  x.strokeStyle = 'rgba(90, 60, 30, 0.55)'
  x.lineWidth = 1.6
  for (const y0 of [9, 21]) {
    x.beginPath()
    for (let i = 0; i <= 16; i++) x.lineTo(i * 8, y0 + (i % 2 ? -4 : 4))
    x.stroke()
  }
  capTex = new THREE.CanvasTexture(c)
  capTex.wrapS = THREE.RepeatWrapping
  capTex.repeat.set(3, 1)
  capTex.colorSpace = THREE.SRGBColorSpace
  return capTex
}
const headMats = new Map()
const headMat = (colour, cap) => {
  const k = colour + cap
  if (!headMats.has(k)) headMats.set(k, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.85, map: cap ? capTexture() : null }))
  return headMats.get(k)
}

export function buildCrowd(scene, RING, cones) {
  const L = gltfLoader()
  const people = []
  const queue = []
  let roar = 0
  let src = null

  let s = 7
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  // three drummers in white on the far side, behind the other fighter
  for (let i = 0; i < 3; i++) queue.push({ drummer: i, a: -Math.PI / 2 + (i - 1) * 0.36, rad: RING + 0.8, row: 0, body: ['m04', 'm00', 'm06'][i], shirt: '#f2ede2', h: 1, ph: i * 3.3, own: false })
  // where they stand: three rows in the arc in front of the camera, which looks along -z
  for (let row = 0; row < 3; row++) {
    const rad = RING + 1.35 + row * 0.8
    const n = Math.floor(rad * 6.3)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + row * 0.25 + (r() - 0.5) * 0.06
      const off = Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2)) // 0 straight ahead
      if (Math.abs(off) > 1.25) continue
      queue.push({ a, rad: rad + (r() - 0.5) * 0.3, row, body: BODIES[Math.floor(r() * BODIES.length)], shirt: SHIRTS[Math.floor(r() * SHIRTS.length)], h: 0.94 + r() * 0.1, talk: r() < 0.3, ph: r() * 10, eager: 0.4 + r() * 0.6, own: r() < 0, arms: ['hang', 'hang', 'hips', 'fold'][Math.floor(r() * 4)] })
    }
  }

  const fitted = new Map()
  const looks = new Map() // each body's own material, by mesh name (clones copy userData as JSON)
  // The soldier's idle stands with the knees bent like a man about to run. People watching stand easier:
  // the legs and the height of the hips go most of the way back to the body's own straight stance.
  function standUp(clip, model, k = 0.75) {
    if (!clip) return clip
    const rest = new Map()
    model.traverse((o) => o.isBone && rest.set(o.name, o))
    const q = new THREE.Quaternion()
    const r = new THREE.Quaternion()
    for (const tr of clip.tracks) {
      const [name, prop] = tr.name.split('.')
      const bone = rest.get(name)
      if (!bone) continue
      if (prop === 'quaternion' && /(UpLeg|Leg|Foot|ToeBase)$/.test(name)) {
        r.copy(bone.quaternion)
        for (let i = 0; i < tr.values.length; i += 4) {
          q.fromArray(tr.values, i).slerp(r, k).toArray(tr.values, i)
        }
      } else if (prop === 'position' && /Hips$/.test(name)) {
        for (let i = 0; i < tr.values.length; i += 3) tr.values[i + 1] += (bone.position.y - tr.values[i + 1]) * k
      }
    }
    return clip
  }

  function clipsFor(body) {
    if (fitted.has(body)) return fitted.get(body)
    const model = src.bodies[body]
    const fit = (g, name) => {
      const raw = g?.anim.animations.find((a) => a.name === name)
      return raw ? retargetClip(raw, g.rig, model) : null
    }
    const c = {
      idle: standUp(fit(src.base, 'Idle'), model),
      talk: standUp(fit(src.moves, 'Idle_Talking_Loop'), model),
      jump: fit(src.moves, 'Jump_Loop'),
      dance: fit(src.dance, 'danceShuffle'),
    }
    fitted.set(body, c)
    return c
  }

  const load = (n) => L.loadAsync(n).catch(() => null)
  Promise.all([Promise.all(BODIES.map((b) => load(`models/crowd/${b}.glb`))), load('models/anim/base-1.glb'), load('models/anim/moves-2.glb'), load('models/anim/dance-1.glb')]).then(([bodies, base, moves, dance]) => {
    if (bodies.some((b) => !b) || !base) return // keep the plain figures
    // the soldier's rig faces -z, the bodies +z: turn it round before fitting its idle to them
    const turned = (g, turn) => {
      if (!g) return null
      const w = new THREE.Group()
      w.add(g.scene)
      if (turn) w.rotation.y = Math.PI
      w.updateMatrixWorld(true)
      return { anim: g, rig: w }
    }
    src = {
      bodies: Object.fromEntries(BODIES.map((b, i) => [b, bodies[i].scene])),
      base: turned(base, true),
      moves: turned(moves, false),
      dance: turned(dance, false),
    }
    for (const b of BODIES) src.bodies[b].traverse((o) => o.isMesh && looks.set(b + ':' + o.name, o.material))
  })

  function addOne(p) {
    const c = clipsFor(p.body)
    if (!c.idle) return
    const model = skeletonClone(src.bodies[p.body])
    model.traverse((o) => {
      if (!o.isMesh) return
      o.material = dressed(looks.get(p.body + ':' + o.name) ?? o.material, p.shirt, p.own ? 0 : 1)
      o.castShadow = p.row < 2
      o.receiveShadow = true
      o.frustumCulled = false
    })
    const g = new THREE.Group()
    g.add(model)
    g.position.set(Math.cos(p.a) * p.rad, 0, Math.sin(p.a) * p.rad)
    g.rotation.y = Math.atan2(-g.position.x, -g.position.z) + (r() - 0.5) * 0.3
    const box = new THREE.Box3().setFromObject(model, true)
    g.scale.setScalar((1.7 * p.h) / Math.max(1, box.max.y - box.min.y))
    scene.add(g)
    const bone = {}
    model.traverse((o) => o.isBone && (bone[o.name.replace(/^mixamorig:?/, '')] = o))
    headwear(p, model, bone, g)
    let drum = null
    if (p.drummer !== undefined) {
      drum = makeDrum(p.drummer === 1)
      drum.g.position.set(0, 0.98, 0.22)
      g.add(drum.g)
      drum.bone = bone
    }
    const mixer = new THREE.AnimationMixer(model)
    const calm = mixer.clipAction(p.talk && c.talk ? c.talk : c.idle)
    const loud = mixer.clipAction((p.ph > 5 ? c.jump : c.dance) ?? c.idle)
    calm.play()
    loud.play()
    calm.time = p.ph
    loud.time = p.ph * 0.7
    loud.setEffectiveWeight(0)
    mixer.timeScale = 0.9 + (p.ph % 1) * 0.25
    people.push({ ...p, g, mixer, calm, loud, w: 0, drum, bone })
  }

  // where the crown of each body's head is and how wide the head is just below it, in the head bone's own
  // space; read once per body from its mesh, before any move has played
  const heads = new Map()
  function headOf(body, model, Head) {
    if (heads.has(body)) return heads.get(body)
    let mesh = null
    model.traverse((o) => o.isSkinnedMesh && !mesh && (mesh = o))
    const pos = mesh.geometry.attributes.position
    const v = new THREE.Vector3()
    const pts = []
    for (let i = 0; i < pos.count; i++) {
      mesh.getVertexPosition(i, v)
      pts.push(Head.worldToLocal(mesh.localToWorld(v.clone())))
    }
    // the head's up in its own space is the world up, since nothing has moved yet
    const up = Head.worldToLocal(Head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1, 0))).normalize()
    const unit = Head.worldToLocal(Head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.01, 0))).length() / 0.01 // head units per metre
    const near = pts.filter((q) => q.length() < 0.35 * unit && q.dot(up) > 0)
    const top = Math.max(...near.map((q) => q.dot(up)))
    const band = near.filter((q) => q.dot(up) > top - 0.06 * unit && q.dot(up) < top - 0.03 * unit)
    const centre = band.reduce((a, q) => a.add(q), new THREE.Vector3()).divideScalar(Math.max(1, band.length))
    centre.addScaledVector(up, -centre.dot(up))
    const radius = Math.max(...band.map((q) => q.clone().addScaledVector(up, -q.dot(up)).distanceTo(centre)))
    const h = { up, unit, top, centre, radius }
    heads.set(body, h)
    return h
  }
  const capGeo = new THREE.CylinderGeometry(1, 1.04, 1, 22, 1, false)
  const tieGeo = new THREE.SphereGeometry(1, 18, 12)
  const knotGeo = new THREE.SphereGeometry(1, 10, 8)
  // the men wear the Hausa cap (hula); the women tie their heads
  function headwear(p, model, bone, g) {
    if (!bone.Head || HATTED.has(p.body)) return
    g.updateMatrixWorld(true)
    const h = headOf(p.body, model, bone.Head)
    const man = p.body[0] === 'm'
    const pick = (list) => list[Math.floor((p.ph * 7.31) % list.length)]
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), h.up)
    const m = h.unit // metres to head units
    if (man) {
      const cap = new THREE.Mesh(capGeo, headMat(p.drummer !== undefined ? '#f4efe4' : pick(CAPS), true))
      const tall = 0.085 * m
      cap.scale.set(h.radius * 1.03, tall, h.radius * 1.03)
      cap.quaternion.copy(q)
      cap.position.copy(h.centre).addScaledVector(h.up, h.top - 0.045 * m + tall / 2)
      bone.Head.add(cap)
    } else {
      const tie = new THREE.Mesh(tieGeo, headMat(pick(TIES), false))
      tie.scale.set(h.radius * 1.14, 0.105 * m, h.radius * 1.2)
      tie.quaternion.copy(q)
      tie.position.copy(h.centre).addScaledVector(h.up, h.top - 0.05 * m)
      const knot = new THREE.Mesh(knotGeo, tie.material)
      knot.scale.set(0.07 * m, 0.05 * m, 0.05 * m)
      knot.quaternion.copy(q)
      // tied at the front, a little to one side
      knot.position.copy(h.centre).addScaledVector(h.up, h.top + 0.035 * m)
      bone.Head.add(tie, knot)
    }
  }

  const _v = new THREE.Vector3()
  // a drummer's hands: the right strikes its head on the beat, the left squeezes the far head
  function play(p, beat) {
    const B = p.drum.bone
    if (!B.RightArm || !B.LeftArm) return
    p.g.updateMatrixWorld(true)
    const k = p.drum.half + 0.035
    const phase = (beat * (p.drummer === 1 ? 1 : 2) + p.drummer * 0.25) % 1
    const lift = Math.pow(Math.sin(Math.PI * phase), 0.6)
    const right = p.g.localToWorld(_v.set(-k - 0.04 - lift * 0.05, 0.98 + lift * 0.16, 0.24 + lift * 0.04).clone())
    reachLimb(B.RightArm, B.RightForeArm, B.RightHand, right, new THREE.Vector3(-1, -0.4, -0.7).transformDirection(p.g.matrixWorld))
    const squeeze = Math.sin(beat * Math.PI * 2 + p.drummer) * 0.01
    const left = p.g.localToWorld(_v.set(k + 0.03 + squeeze, 0.99, 0.24).clone())
    reachLimb(B.LeftArm, B.LeftForeArm, B.LeftHand, left, new THREE.Vector3(1, -0.4, -0.7).transformDirection(p.g.matrixWorld))
  }

  // the soldier's idle holds the forearms up; people watching a bout let them hang, rest them on the hips or fold them
  const _p = new THREE.Vector3()
  // an offset in the person's own frame (x to their left, z forward), turned to the world; its length is kept
  const _q = new THREE.Quaternion()
  const dir = (p, x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(p.g.getWorldQuaternion(_q))
  function rest(p, w, t) {
    const B = p.bone
    if (!B.RightArm || !B.Spine2) return
    p.g.updateMatrixWorld(true)
    const sway = Math.sin(t * 1.3 + p.ph) * 0.015
    for (const side of [1, -1]) {
      const S = side > 0 ? 'Left' : 'Right'
      const sh = B[S + 'Arm'].getWorldPosition(new THREE.Vector3())
      let target
      let pole
      if (p.arms === 'hips') {
        target = B.Hips.getWorldPosition(_p).add(dir(p, side * 0.17, 0.07, -0.02).multiplyScalar(p.g.scale.x))
        pole = dir(p, side, 0, -0.4)
      } else if (p.arms === 'fold') {
        target = B.Spine2.getWorldPosition(_p).add(dir(p, -side * 0.09, side * 0.03 - 0.08, 0.17).multiplyScalar(p.g.scale.x))
        pole = dir(p, side * 0.5, -1, 0)
      } else {
        target = sh.clone().add(dir(p, side * 0.07, -0.53, 0.05 + sway).multiplyScalar(p.g.scale.x))
        pole = dir(p, side * 0.3, 0, -1)
      }
      reachLimb(B[S + 'Arm'], B[S + 'ForeArm'], B[S + 'Hand'], target.clone(), pole, w)
    }
  }

  function update(t, dt, beat = 0) {
    roar = Math.max(0, roar - dt * 0.5)
    // bring people in a few at a time, then put the plain figures away
    if (src && queue.length) {
      for (let k = 0; k < 3 && queue.length; k++) addOne(queue.shift())
      if (!queue.length && cones) for (const c of cones) c.visible = false
    }
    for (const p of people) {
      if (p.drum) {
        p.mixer.update(dt)
        play(p, beat)
        continue
      }
      const want = roar * p.eager > 0.35 ? 1 : 0
      p.w += (want - p.w) * Math.min(1, dt * 5)
      p.calm.setEffectiveWeight(1 - p.w)
      p.loud.setEffectiveWeight(p.w)
      p.mixer.update(dt)
      if (!p.talk && p.w < 0.99) rest(p, 1 - p.w, t)
    }
  }

  return { update, cheer: (n = 1) => (roar = Math.min(1, roar + n)), count: () => people.length, people }
}
