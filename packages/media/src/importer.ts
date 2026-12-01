import { assertFileSize, FigsError, LIMITS, type SniffedMedia } from '@figseb/core'
import { decodeAudio, type PcmAudio } from './audio'
import { readHead } from './bytes'
import { sniff } from './sniff'
import { openVisual, type VisualSource } from './visual'

export interface Inspected {
  readonly blob: Blob
  readonly name: string
  readonly media: SniffedMedia
  readonly head: Uint8Array
}

export async function inspectFile(blob: Blob, name = ''): Promise<Inspected> {
  if (blob.size === 0) throw new FigsError('empty-file')
  const head = await readHead(blob)
  const media = sniff(head)
  if (!media) throw new FigsError('unsupported-format')
  assertFileSize(media.category, blob.size)
  return { blob, name, media, head }
}

export async function loadVisual(file: Inspected): Promise<VisualSource> {
  if (file.media.category === 'audio') throw new FigsError('unsupported-format')
  return openVisual(file.blob, file.media.format, file.head)
}

export async function loadAudio(file: Inspected): Promise<PcmAudio> {
  if (file.media.category === 'image') throw new FigsError('unsupported-format')
  if (file.media.category === 'video') {
    return decodeAudio(file.blob, { streaming: true, maxMs: LIMITS.videoMaxMs })
  }
  return decodeAudio(file.blob)
}
