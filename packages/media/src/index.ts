export {
  computePeaks,
  decodeAudio,
  mixToMono,
  pcmFromSamples,
  SAMPLE_RATE,
  sliceAudio,
  type PcmAudio,
} from './audio'
export { detectCapabilities, type Capabilities } from './encode/capabilities'
export { exportSticker, type ExportRequest, type ExportResult } from './encode/sticker'
export { frameIndexAt, frameOffsets, normalizeGifDelay } from './gif'
export { inspectFile, loadAudio, loadVisual, type Inspected } from './importer'
export { canRecord, MicRecorder, type Recording } from './recorder'
export { readImageSize, sniff } from './sniff'
export type { VisualSource } from './visual'
