import type { RoomSpec } from './types'

/** One picture the guided scan asks for. */
export interface ScanView {
  id: string
  label: string
  hint: string
  optional?: boolean
}

export interface PhotoCheck {
  width: number
  height: number
  /** 0-255 average brightness */
  brightness: number
  /** variance of the Laplacian; low means the picture is blurry */
  sharpness: number
  warnings: string[]
}

export const SCAN_VIEWS: ScanView[] = [
  { id: 'wall-1', label: 'الحيطة الأولى', hint: 'قف في نص الأوضة، وصوّر الحيطة كلها من الأرض للسقف.' },
  { id: 'wall-2', label: 'الحيطة التانية', hint: 'لفّ على يمينك وصوّر الحيطة اللي بعدها.' },
  { id: 'wall-3', label: 'الحيطة التالتة', hint: 'كمّل لف وصوّر الحيطة المقابلة.' },
  { id: 'wall-4', label: 'الحيطة الرابعة', hint: 'آخر حيطة، وبكده تبقى لفّيت على الأوضة كلها.' },
  { id: 'door', label: 'الباب', hint: 'صوّر الباب من بعيد شوية عشان يبان عرضه.' },
  { id: 'window', label: 'الشباك', hint: 'صوّر الشباك من قدامه على طول.', optional: true },
  { id: 'floor', label: 'الأرضية', hint: 'صوّر الأرض من فوق شوية عشان الخامة تبان.', optional: true },
  { id: 'ceiling', label: 'السقف', hint: 'صوّر السقف من نص الأوضة.', optional: true },
]

export const REQUIRED_VIEWS = SCAN_VIEWS.filter((v) => !v.optional)

/** Shrink the picture, then measure how dark and how sharp it came out. */
export function analysePhoto(img: HTMLImageElement): PhotoCheck {
  const max = 480
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    return { width: img.naturalWidth, height: img.naturalHeight, brightness: 0, sharpness: 0, warnings: [] }
  }
  ctx.drawImage(img, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data

  const gray = new Float32Array(w * h)
  let sum = 0
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    const v = 0.299 * r + 0.587 * g + 0.114 * b
    gray[i] = v
    sum += v
  }
  const brightness = sum / (w * h)

  // variance of the Laplacian: a sharp picture has strong edges
  let lapSum = 0
  let lapSq = 0
  let n = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const lap = -4 * gray[i] + gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w]
      lapSum += lap
      lapSq += lap * lap
      n++
    }
  }
  const mean = n ? lapSum / n : 0
  const sharpness = n ? lapSq / n - mean * mean : 0

  const warnings: string[] = []
  if (brightness < 45) warnings.push('الصورة معتمة — ولّع النور أو افتح الستارة وصوّر تاني.')
  if (brightness > 218) warnings.push('الصورة فاتحة أوي — في ضوء قوي داخل في الكاميرا.')
  if (sharpness < 60) warnings.push('الصورة مهزوزة — ثبّت الموبايل واستند على حاجة.')
  if (Math.max(img.naturalWidth, img.naturalHeight) < 640) warnings.push('دقة الصورة قليلة — صوّر بجودة أعلى لو تقدر.')

  return { width: img.naturalWidth, height: img.naturalHeight, brightness, sharpness, warnings }
}

/** A phone picture is several megabytes; keep a small copy for the project. */
export function shrinkPhoto(img: HTMLImageElement, max = 900, quality = 0.72): string {
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', quality)
}

export function readPhoto(file: File): Promise<{ dataUrl: string; img: HTMLImageElement }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read-failed'))
    reader.onload = () => {
      const img = new Image()
      img.onload = () => resolve({ dataUrl: String(reader.result), img })
      img.onerror = () => reject(new Error('decode-failed'))
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export interface WallLengths {
  /** the four walls in the order the scan walks around them */
  lengths: [number, number, number, number]
}

export interface RoomFromWalls {
  room: RoomSpec
  /** true when opposite walls disagree, so the room was closed on the average */
  averaged: boolean
  mismatch: number
}

/**
 * Builds the room from the four wall lengths the user typed. A four-wall room
 * only closes if opposite walls are equal, so when they are not the room is
 * built on the average of each pair and the difference is reported back.
 */
export function roomFromWalls({ lengths }: WallLengths, height = 2.8, wallThickness = 0.12): RoomFromWalls {
  const [a, b, c, d] = lengths
  const width = (a + c) / 2
  const depth = (b + d) / 2
  const mismatch = Math.max(Math.abs(a - c), Math.abs(b - d))
  const room: RoomSpec = {
    shape: 'rect',
    width: Math.max(1, +width.toFixed(2)),
    depth: Math.max(1, +depth.toFixed(2)),
    height,
    notch: { width: 0, depth: 0 },
    polygon: [],
    wallThickness,
    openings: [],
  }
  return { room, averaged: mismatch > 0.05, mismatch }
}
