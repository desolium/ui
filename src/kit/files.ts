// File checks shared by the upload field and the prompt composer.
export function acceptsFile(file: File, list: string) {
  const parts = list
    .toLowerCase()
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  if (!parts.length) return true
  const type = file.type.toLowerCase().split(';')[0].trim()
  return parts.some((pattern) => {
    if (pattern === '*' || pattern === '*/*') return true
    if (pattern.startsWith('.')) return file.name.toLowerCase().endsWith(pattern)
    if (pattern.endsWith('/*')) return type.startsWith(pattern.slice(0, -1))
    return pattern === type
  })
}

export function fileSize(bytes: number) {
  const safe = Number.isFinite(bytes) ? Math.max(0, bytes) : 0
  if (safe < 1024) return safe + ' B'
  if (safe < 1048576) return +(safe / 1024).toFixed(1) + ' KB'
  if (safe < 1073741824) return +(safe / 1048576).toFixed(1) + ' MB'
  return +(safe / 1073741824).toFixed(1) + ' GB'
}

export function hasFiles(data: DataTransfer | null | undefined) {
  return Boolean(data && Array.from(data.types).includes('Files'))
}

/** Stays the same when someone picks the same file again. */
export const fileKey = (file: File) => file.name + ':' + file.size + ':' + file.lastModified
export const fileExtension = (name: string) => name.match(/.\.([a-z0-9]{1,4})$/i)?.[1].toUpperCase()
export const countFiles = (count: number) => count + (count === 1 ? ' file' : ' files')
