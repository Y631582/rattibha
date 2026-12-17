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

const WALL_NAMES = ['الحيطة الأولى', 'الحيطة التانية', 'الحيطة التالتة', 'الحيطة الرابعة', 'الحيطة الخامسة', 'الحيطة السادسة']

export const SCAN_VIEWS: ScanView[] = [
  ...WALL_NAMES.map((label, i) => ({
    id: `wall-${i + 1}`,
    label,
    hint: i === 0
      ? 'قف في نص الأوضة، وصوّر الحيطة كلها من الأرض للسقف.'
      : i === WALL_NAMES.length - 1
        ? 'آخر حيطة، وبكده تبقى لفّيت على الأوضة كلها.'
        : 'لفّ على يمينك وصوّر الحيطة اللي بعدها.',
  })),
  { id: 'floor', label: 'الأرضية', hint: 'صوّر الأرض من فوق شوية عشان الخامة تبان.', optional: true },
  { id: 'ceiling', label: 'السقف', hint: 'صوّر السقف من نص الأوضة.', optional: true },
]

/** The views the walk asks for: one per wall, then the rest. */
export function scanViews(wallCount: number): ScanView[] {
  return SCAN_VIEWS.filter((v) => {
    const m = /^wall-(\d+)$/.exec(v.id)
    if (!m) return true
    return Number(m[1]) <= wallCount
  })
}

/** Measure how dark and how sharp a drawn canvas came out. */
export function analyseCanvas(canvas: HTMLCanvasElement, naturalWidth: number, naturalHeight: number): PhotoCheck {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { width: naturalWidth, height: naturalHeight, brightness: 0, sharpness: 0, warnings: [] }
  const w = canvas.width
  const h = canvas.height
  const data = ctx.getImageData(0, 0, w, h).data
  const gray = new Float32Array(w * h)
  let sum = 0
  for (let i = 0; i < w * h; i++) {
    const v = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
    gray[i] = v
    sum += v
  }
  const brightness = sum / (w * h)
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
  if (Math.max(naturalWidth, naturalHeight) < 640) warnings.push('دقة الصورة قليلة — صوّر بجودة أعلى لو تقدر.')
  return { width: naturalWidth, height: naturalHeight, brightness, sharpness, warnings }
}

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
  return analyseCanvas(canvas, img.naturalWidth, img.naturalHeight)
}

export interface VideoFrame {
  dataUrl: string
  thumb: string
  check: PhotoCheck
  /** where in the video it was taken, in seconds */
  time: number
}

/** Pull still frames out of a walk-around video, on the device, no upload. */
export async function extractVideoFrames(file: File, count = 8): Promise<{ duration: number; frames: VideoFrame[] }> {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.src = url
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve()
    video.onerror = () => reject(new Error('video-failed'))
  })
  const duration = video.duration
  const frames: VideoFrame[] = []
  if (!isFinite(duration) || duration < 0.5) {
    URL.revokeObjectURL(url)
    return { duration: 0, frames }
  }

  const grab = (time: number) => new Promise<void>((resolve) => {
    const onSeeked = () => {
      const max = 720
      const scale = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        const check = analyseCanvas(canvas, video.videoWidth, video.videoHeight)
        frames.push({
          dataUrl: canvas.toDataURL('image/jpeg', 0.8),
          thumb: canvas.toDataURL('image/jpeg', 0.6),
          check,
          time,
        })
      }
      video.removeEventListener('seeked', onSeeked)
      resolve()
    }
    video.addEventListener('seeked', onSeeked)
    video.currentTime = Math.min(Math.max(0.05, time), Math.max(0.05, duration - 0.05))
  })

  for (let i = 0; i < count; i++) {
    await grab((duration * (i + 0.5)) / count)
  }
  URL.revokeObjectURL(url)
  return { duration, frames }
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

export interface RoomFromWalls {
  room: RoomSpec
  /** true when the typed walls do not close the room, so it was closed on the average */
  averaged: boolean
  mismatch: number
}

/**
 * Builds the room from the four wall lengths the user typed. A four-wall room
 * only closes if opposite walls are equal, so when they are not the room is
 * built on the average of each pair and the difference is reported back.
 */
export function roomFromWalls(
  shape: 'rect' | 'lshape',
  lengths: number[],
  height = 2.8,
  wallThickness = 0.12,
): RoomFromWalls {
  if (shape === 'lshape' && lengths.length >= 6) {
    const [l1, l2, l3, l4, l5, l6] = lengths
    // an L closes when L1 = L3 + L5 and L6 = L2 + L4; average the two readings
    const width = Math.max(1, (l1 + l3 + l5) / 2)
    const depth = Math.max(1, (l6 + l2 + l4) / 2)
    const notchW = Math.min(Math.max(0.3, l3), width - 0.3)
    const notchD = Math.min(Math.max(0.3, l4), depth - 0.3)
    const mismatch = Math.max(Math.abs(l1 - (l3 + l5)), Math.abs(l6 - (l2 + l4)))
    const room: RoomSpec = {
      shape: 'lshape',
      width: +width.toFixed(2),
      depth: +depth.toFixed(2),
      height,
      notch: { width: +notchW.toFixed(2), depth: +notchD.toFixed(2) },
      polygon: [],
      wallThickness,
      openings: [],
    }
    return { room, averaged: mismatch > 0.05, mismatch }
  }
  const [a = 4, b = 4.5, c = 4, d = 4.5] = lengths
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
