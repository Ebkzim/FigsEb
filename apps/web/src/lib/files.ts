const VIDEO_EXTENSIONS = '.mp4,.m4v,.mov,.qt,.webm,.mkv,.3gp,.ts'

export const VISUAL_ACCEPT = `image/png,image/jpeg,image/webp,image/gif,video/*,${VIDEO_EXTENSIONS}`
export const SOUND_ACCEPT = `audio/*,.mp3,.wav,.ogg,.oga,.opus,.m4a,.aac,.flac,video/*,${VIDEO_EXTENSIONS}`

export function filesFromDataTransfer(data: DataTransfer | null): File[] {
  if (!data) return []
  if (data.files.length > 0) return Array.from(data.files)
  return Array.from(data.items)
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null)
}

export function pickFiles(accept: string): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.addEventListener('change', () => resolve(Array.from(input.files ?? [])), { once: true })
    input.addEventListener('cancel', () => resolve([]), { once: true })
    input.click()
  })
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.rel = 'noopener'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export function canShareFile(file: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
}
