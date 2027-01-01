import { BufferGeometry, Float32BufferAttribute } from 'three'

// The print closes the front of the frame. A solid box just behind the
// lettering can win the depth test on WebKit, even several metres away.
export function signboard(b, panel, key, y, z, width, height, depth, paint, rim, both = false) {
  const positions = [], indices = []
  const w = width / 2, h = height / 2, d = depth / 2
  function rectangle(x, y, z) {
    const first = positions.length / 3
    positions.push(-x, -y, z, x, -y, z, x, y, z, -x, y, z)
    return first
  }
  function join(a, b) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      indices.push(a + i, a + j, b + j, a + i, b + j, b + i)
    }
  }
  const outer = z => rectangle(w + rim, h + rim, z)
  join(outer(-d), outer(d))
  join(outer(d), rectangle(w, h, d))
  if (both) join(rectangle(w, h, -d), outer(-d))
  else {
    const i = outer(-d)
    indices.push(i, i + 2, i + 1, i, i + 3, i + 2)
  }
  const frame = new BufferGeometry()
  frame.setAttribute('position', new Float32BufferAttribute(positions, 3))
  frame.setIndex(indices)
  b.emit(frame.translate(0, y, z), paint)
  panel(b, key, 0, y, z + d, width, height)
  if (both) b.group(0, y, z, Math.PI, () => panel(b, key, 0, 0, d, width, height))
}
