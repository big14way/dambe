// Dust off the ground of the ring: a cloud where a man lands when he goes down, and a little at his feet as he
// steps. Soft sprites from a small pool, drawn in code; only the ones in the air are drawn.

import * as THREE from 'three'

function puffTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31)
  g.addColorStop(0, 'rgba(255,255,255,0.9)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  // a few darker blots so a puff is not a perfect ball
  let s = 5
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  x.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 9; i++) {
    x.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.2})`
    x.beginPath()
    x.arc(12 + r() * 40, 12 + r() * 40, 4 + r() * 7, 0, Math.PI * 2)
    x.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function makeDust(scene, n = 48) {
  const tex = puffTexture()
  const pool = []
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#e2cdb0', transparent: true, depthWrite: false, opacity: 0 }))
    s.visible = false
    scene.add(s)
    pool.push({ s, life: 0, max: 1, v: new THREE.Vector3(), size: 0.3, alpha: 0.4 })
  }
  let next = 0

  /** a puff of `count` motes around `at` (on the ground), spreading `spread` metres and rising `rise` */
  function puff(at, { count = 6, spread = 0.3, size = 0.35, rise = 0.25, life = 1.4, alpha = 0.45 } = {}) {
    for (let i = 0; i < count; i++) {
      const p = pool[next]
      next = (next + 1) % n
      const a = Math.random() * Math.PI * 2
      const r = Math.random() * spread
      p.s.position.set(at.x + Math.cos(a) * r, 0.06 + Math.random() * 0.12, at.z + Math.sin(a) * r)
      const out = (0.4 + Math.random() * 0.6) * spread * 1.6
      p.v.set(Math.cos(a) * out, rise * (0.5 + Math.random()), Math.sin(a) * out)
      p.life = 0
      p.max = life * (0.7 + Math.random() * 0.6)
      p.size = size * (0.6 + Math.random() * 0.8)
      p.alpha = alpha
      p.s.material.rotation = Math.random() * Math.PI * 2
      p.s.visible = true
    }
  }

  function update(dt) {
    for (const p of pool) {
      if (!p.s.visible) continue
      p.life += dt
      const k = p.life / p.max
      if (k >= 1) {
        p.s.visible = false
        continue
      }
      p.s.position.addScaledVector(p.v, dt)
      p.v.multiplyScalar(Math.exp(-2.4 * dt)) // the air slows it
      const size = p.size * (1 + k * 1.8)
      p.s.scale.set(size, size, 1)
      p.s.material.opacity = p.alpha * (1 - k) * (1 - k) * Math.min(1, p.life * 10)
    }
  }

  return { puff, update }
}
