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
