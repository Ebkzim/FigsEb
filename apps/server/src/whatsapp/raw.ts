import { proto } from 'baileys'
import protobuf from 'protobufjs/minimal.js'

const RAW = Symbol('figseb.raw')

type RawCarrier = { [RAW]?: Uint8Array }
type PushWriter = protobuf.Writer & {
  _push(
    fn: (val: Uint8Array, buf: Uint8Array, pos: number) => void,
    len: number,
    val: Uint8Array,
  ): protobuf.Writer
}

let installed = false

export function installRawEncoder(): void {
  if (installed) return
  installed = true
  const original = proto.Message.encode.bind(proto.Message)
  proto.Message.encode = ((message: proto.IMessage & RawCarrier, writer?: protobuf.Writer) => {
    const bytes = message?.[RAW]
    if (!bytes) return original(message, writer)
    const target = (writer ?? protobuf.Writer.create()) as PushWriter
    return target._push((val, buf, pos) => buf.set(val, pos), bytes.length, bytes)
  }) as typeof proto.Message.encode
}

export function rawMessage(bytes: Uint8Array, hints: proto.IMessage): proto.IMessage {
  const message: proto.IMessage & RawCarrier = { ...hints }
  Object.defineProperty(message, RAW, { value: bytes, enumerable: false })
  return message
}

export function varint(value: number | bigint): Uint8Array {
  let v = BigInt(value)
  if (v < 0n) throw new RangeError('negative varint')
  const out: number[] = []
  do {
    let byte = Number(v & 0x7fn)
    v >>= 7n
    if (v > 0n) byte |= 0x80
    out.push(byte)
  } while (v > 0n)
  return Uint8Array.from(out)
}

export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

export const fieldBytes = (field: number, bytes: Uint8Array): Uint8Array =>
  concat(varint((field << 3) | 2), varint(bytes.length), bytes)

export const fieldVarint = (field: number, value: number | bigint): Uint8Array =>
  concat(varint(field << 3), varint(value))
