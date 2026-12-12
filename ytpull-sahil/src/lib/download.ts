/**
 * Download helper with a real progress bar.
 * Reads the stream chunk by chunk so the user sees actual bytes, not a fake spinner.
 * Created by Sahil Pathak
 */

export type Progress = {
  phase: 'preparing' | 'downloading' | 'saving' | 'done' | 'error'
  loaded: number
  total: number
  percent: number
  speedBps: number
}

function filenameFromHeaders(res: Response, fallback: string) {
  const cd = res.headers.get('content-disposition') || ''
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd)
  const plain = /filename="?([^";]+)"?/i.exec(cd)
  if (star) {
    try {
      return decodeURIComponent(star[1])
    } catch {
      /* fall through */
    }
  }
  if (plain) return plain[1]
  return fallback
}

export async function downloadWithProgress(
  url: string,
  fileName: string,
  onProgress: (p: Progress) => void,
  signal?: AbortSignal
): Promise<void> {
  const started = performance.now()
  onProgress({ phase: 'preparing', loaded: 0, total: 0, percent: 0, speedBps: 0 })

  const res = await fetch(url, { signal })
  if (!res.ok) {
    let message = `Server replied ${res.status}`
    try {
      const j = await res.json()
      if (j?.error) message = j.error
    } catch {
      /* ignore */
    }
    throw new Error(message)
  }

  const total = Number(res.headers.get('content-length') || 0)
  const type = res.headers.get('content-type') || 'application/octet-stream'
  const name = filenameFromHeaders(res, fileName)

  if (!res.body) throw new Error('Your browser does not support streaming downloads.')

  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let loaded = 0

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      chunks.push(value)
      loaded += value.byteLength
      const elapsed = Math.max((performance.now() - started) / 1000, 0.001)
      onProgress({
        phase: 'downloading',
        loaded,
        total,
        percent: total ? Math.min(99, (loaded / total) * 100) : 0,
        speedBps: loaded / elapsed,
      })
    }
  }

  onProgress({ phase: 'saving', loaded, total: total || loaded, percent: 100, speedBps: 0 })

  const blob = new Blob(chunks as BlobPart[], { type })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 60_000)

  onProgress({ phase: 'done', loaded, total: total || loaded, percent: 100, speedBps: 0 })
}

export function prettyBytes(n: number): string {
  if (!n) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1)
  return `${(n / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}
