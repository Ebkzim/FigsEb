import { proto } from 'baileys'
import { describe, expect, it } from 'vitest'
import { installRawEncoder, rawMessage, varint } from '../src/whatsapp/raw.ts'
import { encodeSoundSticker } from '../src/whatsapp/sound-sticker.ts'
import { fields, one } from './wire.ts'

const media = (seed: number) => ({
  url: `https://mmg.whatsapp.net/v/${seed}.enc`,
  directPath: `/v/${seed}.enc`,
  mediaKey: new Uint8Array(32).fill(seed),
  fileSha256: new Uint8Array(32).fill(seed + 1),
  fileEncSha256: new Uint8Array(32).fill(seed + 2),
  fileLength: 1000 + seed,
  mediaKeyTimestamp: 1_700_000_000,
})

describe('sound sticker encoding', () => {
  const bytes = encodeSoundSticker({
    sticker: media(1),
    audio: { ...media(7), seconds: 9 },
    emoji: '🔊',
    sentAt: 1_700_000_000_000,
    secret: new Uint8Array(32).fill(9),
  })

  it('matches the captured layout', () => {
    const root = fields(bytes)
    expect(fields(one(root, 35)).get(3)?.[0]).toEqual(new Uint8Array(32).fill(9))
    const wrapped = fields(one(fields(one(root, 134)), 1))
    const sticker = fields(one(wrapped, 26))
    expect(new TextDecoder().decode(one(sticker, 5))).toBe('image/webp')
    expect(new TextDecoder().decode(one(sticker, 25))).toBe('🔊')
    const audio = fields(one(sticker, 26))
    expect(new TextDecoder().decode(one(audio, 2))).toBe('audio/ogg; codecs=opus')
    expect(one(audio, 7)).toEqual(new Uint8Array(32).fill(7))
    const keyRef = fields(one(fields(one(audio, 17)), 74))
    expect(one(keyRef, 2)).toEqual(new Uint8Array(32).fill(7))
  })

  it('keeps known sticker fields decodable by baileys', () => {
    const sticker = one(fields(one(fields(one(fields(bytes), 134)), 1)), 26)
    const decoded = proto.Message.StickerMessage.decode(sticker)
    expect(decoded.isAnimated).toBe(true)
    expect(decoded.url).toBe('https://mmg.whatsapp.net/v/1.enc')
  })

  it('emits raw bytes through the patched encoder, nested too', () => {
    installRawEncoder()
    const message = rawMessage(bytes, { stickerMessage: {} })
    expect(Buffer.from(proto.Message.encode(message).finish())).toEqual(Buffer.from(bytes))
    const outer = proto.Message.encode({
      deviceSentMessage: { destinationJid: 'x@s.whatsapp.net', message },
    }).finish()
    const inner = one(fields(one(fields(outer), 31)), 2)
    expect(Buffer.from(inner)).toEqual(Buffer.from(bytes))
  })

  it('encodes varints like protobuf', () => {
    expect(Array.from(varint(1))).toEqual([1])
    expect(Array.from(varint(300))).toEqual([0xac, 0x02])
    expect(() => varint(-1)).toThrow()
  })
})
