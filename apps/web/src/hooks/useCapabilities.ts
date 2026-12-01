import { detectCapabilities, type Capabilities } from '@figseb/media'
import { useEffect, useState } from 'react'

const PENDING: Capabilities = { mp4: true, webm: true, webp: true }

export function useCapabilities(): Capabilities {
  const [capabilities, setCapabilities] = useState<Capabilities>(PENDING)
  useEffect(() => {
    let alive = true
    void detectCapabilities().then((result) => {
      if (alive) setCapabilities(result)
    })
    return () => {
      alive = false
    }
  }, [])
  return capabilities
}
