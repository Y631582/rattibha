import { useEffect, useState } from 'react'

/**
 * A plain frames-per-second readout, so real numbers can come from a real
 * phone instead of a guess. Cheap: one animation frame counter per second.
 */
export function FpsBadge() {
  const [fps, setFps] = useState(0)

  useEffect(() => {
    let frames = 0
    let last = performance.now()
    let raf = 0
    const loop = () => {
      frames++
      const now = performance.now()
      if (now - last >= 1000) {
        setFps(Math.round((frames * 1000) / (now - last)))
        frames = 0
        last = now
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  if (!fps) return null
  return (
    <span className="num inline-flex items-center gap-1 text-[10.5px] text-ink-400" title="عدد الإطارات في الثانية على الجهاز ده">
      {fps} fps
    </span>
  )
}
