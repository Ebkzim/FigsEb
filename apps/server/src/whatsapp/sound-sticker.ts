import { randomBytes } from 'node:crypto'
import { proto } from 'baileys'
import { concat, fieldBytes, fieldVarint } from './raw.ts'

export const STICKER_FIELD = 26
export const STICKER_AUDIO_FIELD = 26
export const STICKER_EMOJI_FIELD = 25
export const SOUND_STICKER_WRAPPER_FIELD = 134
export const AUDIO_KEY_CONTEXT_FIELD = 74

export interface UploadedMedia {
  readonly url: string
  readonly directPath: string
  readonly mediaKey: Uint8Array
  readonly fileSha256: Uint8Array
  readonly fileEncSha256: Uint8Array
  readonly fileLength: number
  readonly mediaKeyTimestamp: number
}

export interface SoundStickerParts {
  readonly sticker: UploadedMedia
  readonly audio: UploadedMedia & { readonly seconds: number }
  readonly emoji: string
  readonly sentAt: number
  readonly secret?: Uint8Array
}

export function encodeSoundSticker(parts: SoundStickerParts): Uint8Array {
  const { sticker, audio } = parts
  const audioBytes = concat(
    proto.Message.AudioMessage.encode({
      url: audio.url,
      mimetype: 'audio/ogg; codecs=opus',
      fileSha256: audio.fileSha256,
      fileLength: audio.fileLength,
      seconds: audio.seconds,
      mediaKey: audio.mediaKey,
      fileEncSha256: audio.fileEncSha256,
      directPath: audio.directPath,
      mediaKeyTimestamp: audio.mediaKeyTimestamp,
    }).finish(),
    fieldBytes(
      17,
      fieldBytes(AUDIO_KEY_CONTEXT_FIELD, concat(fieldVarint(1, 1), fieldBytes(2, audio.mediaKey))),
    ),
  )
  const stickerBytes = concat(
    proto.Message.StickerMessage.encode({
      url: sticker.url,
      fileSha256: sticker.fileSha256,
      fileEncSha256: sticker.fileEncSha256,
      mediaKey: sticker.mediaKey,
      mimetype: 'image/webp',
      height: 64,
      width: 64,
      directPath: sticker.directPath,
      fileLength: sticker.fileLength,
      mediaKeyTimestamp: sticker.mediaKeyTimestamp,
      isAnimated: true,
      stickerSentTs: parts.sentAt,
      isAvatar: false,
      isAiSticker: false,
      isLottie: false,
    }).finish(),
    fieldVarint(24, 0),
    fieldBytes(STICKER_EMOJI_FIELD, new TextEncoder().encode(parts.emoji)),
    fieldBytes(STICKER_AUDIO_FIELD, audioBytes),
  )
  const context = proto.MessageContextInfo.encode({
    messageSecret: parts.secret ?? randomBytes(32),
  }).finish()
  return concat(
    fieldBytes(35, context),
    fieldBytes(SOUND_STICKER_WRAPPER_FIELD, fieldBytes(1, fieldBytes(STICKER_FIELD, stickerBytes))),
  )
}
