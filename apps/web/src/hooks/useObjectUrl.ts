import { useEffect } from 'react'

interface Entry {
  readonly url: string
  refs: number
}

const entries = new WeakMap<Blob, Entry>()

function acquire(blob: Blob): Entry {
  let entry = entries.get(blob)
  if (!entry) {
    entry = { url: URL.createObjectURL(blob), refs: 0 }
    entries.set(blob, entry)
  }
  return entry
}

function release(blob: Blob, entry: Entry): void {
  entry.refs -= 1
  setTimeout(() => {
    if (entry.refs > 0 || entries.get(blob) !== entry) return
    URL.revokeObjectURL(entry.url)
    entries.delete(blob)
  }, 0)
}

export function useObjectUrl(blob: Blob | null): string | null {
  const url = blob ? acquire(blob).url : null
  useEffect(() => {
    if (!blob) return
    const entry = acquire(blob)
    entry.refs += 1
    return () => release(blob, entry)
  }, [blob])
  return url
}
