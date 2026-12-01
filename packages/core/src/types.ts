export type ImageFormat = 'png' | 'jpeg' | 'webp' | 'gif'
export type VideoFormat = 'mp4' | 'mov' | 'webm' | 'mkv' | 'ts'
export type AudioFormat = 'mp3' | 'wav' | 'ogg' | 'm4a' | 'aac' | 'flac'

export type MediaCategory = 'image' | 'video' | 'audio'

export type SniffedMedia =
  | { readonly category: 'image'; readonly format: ImageFormat }
  | { readonly category: 'video'; readonly format: VideoFormat }
  | { readonly category: 'audio'; readonly format: AudioFormat }

export type VisualKind = 'still' | 'animation' | 'video'

export type ExportFormat = 'mp4' | 'webm' | 'webp'

export interface Size {
  readonly width: number
  readonly height: number
}

export interface Crop {
  readonly x: number
  readonly y: number
  readonly zoom: number
}

export interface SquareRect {
  readonly x: number
  readonly y: number
  readonly side: number
}

export interface TimeWindow {
  readonly startMs: number
  readonly durationMs: number
}
