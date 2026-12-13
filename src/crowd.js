// The people round the ring: MakeHuman bodies in everyday clothes (one mesh and one texture each, so a
// person costs one draw call), standing in the part of the circle the fighter can see. They idle, talk
// with their hands, and jump and dance when a blow lands. Moves from Mixamo and Quaternius are fitted to
// each body (retarget.js), a few each frame so nothing stalls.

import * as THREE from 'three'
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js'
import { retargetClip } from './retarget.js'
import { gltfLoader } from './body.js'

const BODIES = ['m00', 'm02', 'm04', 'm06', 'm08', 'f01', 'f03', 'f05', 'f07', 'f09']
const SHIRTS = ['#f2ede2', '#1f4fa8', '#d8901c', '#2f8a44', '#a82a24', '#efe3c4', '#6a2a7a', '#e05a8a', '#a85a1c', '#2a9ab0', '#f0c419', '#f2ede2', '#7a1f2a', '#1a7a6a']

// clothes (the top right of the texture) dyed one colour, keeping their folds: most people look to be in a
// kaftan; a few keep their own clothes (amount 0)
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
        diffuseColor.rgb = mix(diffuseColor.rgb, tint * (0.3 + sqrt(l) * 0.95), dye);
      }`,
    )
  }
  m.customProgramCacheKey = () => 'crowd-dye'
  return m
}

export function buildCrowd(scene, RING, cones) {
  const L = gltfLoader()
  const people = []
  const queue = []
  let roar = 0
  let src = null

  // where they stand: three rows in the arc in front of the camera, which looks along -z
  let s = 7
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let row = 0; row < 3; row++) {
    const rad = RING + 1.35 + row * 0.8
    const n = Math.floor(rad * 6.3)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + row * 0.25 + (r() - 0.5) * 0.06
      const off = Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2)) // 0 straight ahead
      if (Math.abs(off) > 1.25) continue
      queue.push({ a, rad: rad + (r() - 0.5) * 0.3, row, body: BODIES[Math.floor(r() * BODIES.length)], shirt: SHIRTS[Math.floor(r() * SHIRTS.length)], h: 0.94 + r() * 0.1, talk: r() < 0.35, ph: r() * 10, eager: 0.4 + r() * 0.6, own: r() < 0.25 })
    }
  }

  const fitted = new Map()
  const looks = new Map() // each body's own material, by mesh name (clones copy userData as JSON)
  function clipsFor(body) {
    if (fitted.has(body)) return fitted.get(body)
    const model = src.bodies[body]
    const fit = (g, name) => {
      const raw = g?.anim.animations.find((a) => a.name === name)
      return raw ? retargetClip(raw, g.rig, model) : null
    }
    const c = {
      idle: fit(src.base, 'Idle'),
      talk: fit(src.moves, 'Idle_Talking_Loop'),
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
    const mixer = new THREE.AnimationMixer(model)
    const calm = mixer.clipAction(p.talk && c.talk ? c.talk : c.idle)
    const loud = mixer.clipAction((p.ph > 5 ? c.jump : c.dance) ?? c.idle)
    calm.play()
    loud.play()
    calm.time = p.ph
    loud.time = p.ph * 0.7
    loud.setEffectiveWeight(0)
    mixer.timeScale = 0.9 + (p.ph % 1) * 0.25
    people.push({ ...p, g, mixer, calm, loud, w: 0 })
  }

  function update(t, dt) {
    roar = Math.max(0, roar - dt * 0.5)
    // bring people in a few at a time, then put the plain figures away
    if (src && queue.length) {
      for (let k = 0; k < 3 && queue.length; k++) addOne(queue.shift())
      if (!queue.length && cones) for (const c of cones) c.visible = false
    }
    for (const p of people) {
      const want = roar * p.eager > 0.35 ? 1 : 0
      p.w += (want - p.w) * Math.min(1, dt * 5)
      p.calm.setEffectiveWeight(1 - p.w)
      p.loud.setEffectiveWeight(p.w)
      p.mixer.update(dt)
    }
  }

  return { update, cheer: (n = 1) => (roar = Math.min(1, roar + n)), count: () => people.length }
}
