import { useEffect, useMemo } from 'react'
import { useObjectUrl } from '../../hooks/useObjectUrl'

export const READY_TIMEOUT_MS = 2500

function createVideo(url: string): HTMLVideoElement {
  const element = document.createElement('video')
  element.muted = true
  element.playsInline = true
  element.preload = 'auto'
  element.disablePictureInPicture = true
  element.src = url
  return element
}

export type VideoPair = readonly [HTMLVideoElement, HTMLVideoElement]

export function useVideoPair(blob: Blob | null): VideoPair | null {
  const url = useObjectUrl(blob)
  const pair = useMemo<VideoPair | null>(
    () => (url ? [createVideo(url), createVideo(url)] : null),
    [url],
  )

  useEffect(() => {
    if (!pair) return
    return () => pair.forEach((element) => element.pause())
  }, [pair])

  return pair
}

export function videoFailed(
  video: HTMLVideoElement,
  everReady: boolean,
  since: number,
  now: number,
): boolean {
  if (video.error !== null) return true
  return !everReady && video.readyState < 2 && now - since > READY_TIMEOUT_MS
}
