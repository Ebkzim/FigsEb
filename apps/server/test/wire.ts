export type Fields = Map<number, Uint8Array[]>

function varint(buf: Uint8Array, pos: number): [number, number] {
  let result = 0
  let shift = 0
  let i = pos
  for (;;) {
    const b = buf[i++] ?? 0
    result += (b & 0x7f) * 2 ** shift
    if ((b & 0x80) === 0) return [result, i]
    shift += 7
  }
}

export function fields(buf: Uint8Array): Fields {
  const out: Fields = new Map()
  let pos = 0
  while (pos < buf.length) {
    const [key, p1] = varint(buf, pos)
    const field = Math.floor(key / 8)
    const wire = key % 8
    let value: Uint8Array
    if (wire === 0) {
      const [n, p2] = varint(buf, p1)
      value = Uint8Array.of(n)
      pos = p2
    } else if (wire === 2) {
      const [len, p2] = varint(buf, p1)
      value = buf.subarray(p2, p2 + len)
      pos = p2 + len
    } else {
      throw new Error(`unexpected wire type ${wire}`)
    }
    out.set(field, [...(out.get(field) ?? []), value])
  }
  return out
}

export function one(f: Fields, n: number): Uint8Array {
  const v = f.get(n)?.[0]
  if (!v) throw new Error(`missing field ${n}`)
  return v
}
