import { useEffect, useMemo } from 'react'
import { useObjectUrl } from '../../hooks/useObjectUrl'

export function useVideoElement(blob: Blob | null): HTMLVideoElement | null {
  const url = useObjectUrl(blob)
  const video = useMemo(() => {
    if (!url) return null
    const element = document.createElement('video')
    element.muted = true
    element.playsInline = true
    element.preload = 'auto'
    element.disablePictureInPicture = true
    element.src = url
    return element
  }, [url])

  useEffect(() => {
    if (!video) return
    return () => video.pause()
  }, [video])

  return video
}

export function videoFailed(video: HTMLVideoElement, since: number, now: number): boolean {
  return video.error !== null || (video.readyState < 2 && now - since > 1500)
}

export function syncVideo(video: HTMLVideoElement, atMs: number, driftMs: number): boolean {
  if (video.error) return false
  if (video.paused) void video.play().catch(() => undefined)
  if (Math.abs(video.currentTime * 1000 - atMs) > driftMs && !video.seeking) {
    video.currentTime = atMs / 1000
  }
  return video.readyState >= 2
}
