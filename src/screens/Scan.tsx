import { AlertTriangle, ArrowRight, Camera, Check, Image as ImageIcon, Ruler } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Field, NumberInput, Select } from '../components/ui'
import { db } from '../lib/db'
import { fmtArea, polygonBounds, roomPolygon, wallsOf } from '../lib/geometry'
import { t } from '../lib/i18n'
import { newProject } from '../lib/project'
import type { Opening, RoomSpec } from '../lib/types'
import { analysePhoto, readPhoto, roomFromWalls, scanViews, shrinkPhoto, type PhotoCheck, type ScanView } from '../lib/scan'
import { useSession } from '../lib/session'
import { uid } from '../lib/geometry'

type Shot = { dataUrl: string; thumb: string; check: PhotoCheck }

/** The room as it is being built, with the walls numbered in walking order. */
function WallOrder({ room }: { room: RoomSpec }) {
  const poly = roomPolygon(room)
  const walls = wallsOf(poly)
  const b = polygonBounds(poly)
  const pad = 0.6
  const w = b.maxX - b.minX + pad * 2
  const h = b.maxZ - b.minZ + pad * 2
  const tx = (x: number) => x - b.minX + pad
  const tz = (z: number) => z - b.minZ + pad
  const points = poly.map((p) => `${tx(p.x).toFixed(2)},${tz(p.z).toFixed(2)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="ترتيب الحيوط">
      <polygon points={points} fill="#F4EFE5" stroke="#0F5A49" strokeWidth={0.05} strokeLinejoin="round" />
      {walls.map((wall) => {
        const mx = (wall.a.x + wall.b.x) / 2 + wall.normal.x * 0.32
        const mz = (wall.a.z + wall.b.z) / 2 + wall.normal.z * 0.32
        const sx = (wall.a.x + wall.b.x) / 2 - wall.normal.x * 0.02
        const sz = (wall.a.z + wall.b.z) / 2 - wall.normal.z * 0.02
        return (
          <g key={wall.index}>
            <circle cx={tx(mx)} cy={tz(mz)} r={0.34} fill="#0F5A49" />
            <text x={tx(mx)} y={tz(mz)} textAnchor="middle" dominantBaseline="central"
              fontSize={0.46} fontWeight="700" fill="#fff" style={{ fontFamily: 'Cairo, sans-serif' }}>
              {wall.index + 1}
            </text>
            {/* walking direction */}
            <line x1={tx(sx)} y1={tz(sz)} x2={tx(mx + wall.normal.x * -0.05)} y2={tz(mz + wall.normal.z * -0.05)} stroke="#C08F2F" strokeWidth={0.03} />
          </g>
        )
      })}
    </svg>
  )
}

export function Scan() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [shots, setShots] = useState<Record<string, Shot>>({})
  const [shape, setShape] = useState<'rect' | 'lshape'>('rect')
  const [rectLens, setRectLens] = useState<number[]>([4, 4.5, 4, 4.5])
  const [lLens, setLLens] = useState<number[]>([5, 3.5, 2, 2.5, 3, 6])
  const [door, setDoor] = useState({ wall: 0, width: 0.9, height: 2.1, offset: -1 })
  const [win, setWin] = useState({ wall: 2, width: 1.2, height: 1.3, sill: 0.9, offset: -1 })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const inputs = useRef<Record<string, HTMLInputElement | null>>({})

  const wallCount = shape === 'lshape' ? 6 : 4
  const views: ScanView[] = useMemo(() => scanViews(wallCount), [wallCount])
  const required = views.filter((v) => !v.optional)
  const done = required.filter((v) => shots[v.id]).length
  const wallsDone = required.every((v) => shots[v.id])
  const activeLengths = shape === 'lshape' ? lLens : rectLens
  const built = useMemo(() => roomFromWalls(shape, activeLengths), [shape, activeLengths.join(',')])
  const total = required.length
  const wallLens = wallsOf(roomPolygon(built.room)).map((w) => w.length)
  const clampOffset = (offset: number, width: number, wallIndex: number) => {
    const max = Math.max(0, (wallLens[wallIndex] ?? 4) - width)
    return Math.min(Math.max(0, offset < 0 ? max / 2 : offset), max)
  }

  const pick = async (viewId: string, file: File | undefined) => {
    if (!file) return
    setBusy(viewId)
    setError('')
    try {
      const { dataUrl, img } = await readPhoto(file)
      const check = analysePhoto(img)
      const thumb = shrinkPhoto(img) || dataUrl
      setShots((s) => ({ ...s, [viewId]: { dataUrl, thumb, check } }))
    } catch {
      setError('مش عارفين نقرا الصورة دي. جرّب صورة تانية.')
    } finally {
      setBusy(null)
    }
  }

  const create = async () => {
    if (!user) return
    setBusy('create')
    try {
      const room = { ...built.room, openings: [] as Opening[] }
      const walls = wallsOf(roomPolygon(room))
      if (shots.door) {
        const wall = walls[door.wall]
        if (wall) room.openings.push({
          id: uid('opn'), wallIndex: door.wall, type: 'door',
          offset: clampOffset(door.offset, door.width, door.wall),
          width: door.width, height: door.height, sill: 0,
        })
      }
      if (shots.window) {
        const wall = walls[win.wall]
        if (wall) room.openings.push({
          id: uid('opn'), wallIndex: win.wall, type: 'window',
          offset: clampOffset(win.offset, win.width, win.wall),
          width: win.width, height: win.height, sill: win.sill,
        })
      }
      const project = newProject(user.id, name.trim() || 'أوضة ممسوحة', '', room)
      await db.projects.add(project)
      const rows = Object.entries(shots).map(([viewId, shot]) => ({
        id: uid('scan'),
        projectId: project.id,
        viewId,
        dataUrl: shot.thumb || shot.dataUrl,
        brightness: shot.check.brightness,
        sharpness: shot.check.sharpness,
        createdAt: Date.now(),
      }))
      if (rows.length) await db.scans.bulkAdd(rows)
      navigate(`/app/p/${project.id}`)
    } catch {
      setError('حصلت مشكلة وإحنا بنحفظ المشروع. جرّب تاني.')
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 pt-5">
      <button onClick={() => navigate('/app/new')} className="mb-3 flex items-center gap-1 text-[12.5px] font-bold text-ink-500 dark:text-ink-300">
        <ArrowRight size={15} /> رجوع
      </button>

      <h1 className="text-[20px] font-extrabold text-ink-900 dark:text-white">مسح الأوضة بالصور</h1>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-500 dark:text-ink-300">
        هنمشي على الأوضة حيطة حيطة، وتصوّر كل واحدة. الصور بتتحفظ مع المشروع، والأبعاد اللي بتكتبها بنفسك هي اللي بتبني الأوضة — الكاميرا لوحدها مش بتقيس بالمليمتر، فمش بنبيعك وهم.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {([
          { id: 'rect' as const, title: 'أوضة مستطيلة', sub: '٤ حيوط' },
          { id: 'lshape' as const, title: 'أوضة على شكل L', sub: '٦ حيوط' },
        ]).map((o) => (
          <button
            key={o.id}
            onClick={() => setShape(o.id)}
            className={`rounded-xl border p-2.5 text-start transition ${shape === o.id ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-900/30' : 'border-ink-200 hover:border-ink-300 dark:border-ink-700'}`}
          >
            <span className="block text-[12.5px] font-bold text-ink-800 dark:text-ink-100">{o.title}</span>
            <span className="block text-[11px] text-ink-400">{o.sub}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-700">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>
        <span className="num text-[12px] font-extrabold text-ink-600 dark:text-ink-200">{done} / {total}</span>
      </div>

      <div className="mt-4 space-y-2">
        {views.map((v) => {
          const shot = shots[v.id]
          return (
            <div key={v.id} className="surface rounded-xl p-3">
              <div className="flex items-start gap-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-ink-100 dark:bg-ink-800">
                  {shot ? (
                    <img src={shot.dataUrl} alt={v.label} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-300"><ImageIcon size={20} /></div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-bold text-ink-800 dark:text-ink-100">{v.label}</p>
                    {shot ? <Badge tone="ok">تم</Badge> : v.optional ? <Badge tone="neutral">اختياري</Badge> : <Badge tone="warn">ناقص</Badge>}
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-400">{v.hint}</p>
                  {shot?.check.warnings.map((w) => (
                    <p key={w} className="mt-1 flex items-start gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {w}
                    </p>
                  ))}
                  {shot && shot.check.warnings.length === 0 && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <Check size={12} /> الصورة واضحة ({Math.round(shot.check.brightness)} إضاءة، {Math.round(shot.check.sharpness)} حدة)
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  <Button
                    size="sm"
                    variant={shot ? 'secondary' : 'primary'}
                    onClick={() => inputs.current[v.id]?.click()}
                  >
                    <Camera size={14} /> {busy === v.id ? '…' : shot ? 'بدّل' : 'صوّر'}
                  </Button>
                  <input
                    ref={(el) => { inputs.current[v.id] = el }}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    data-scan-input={v.id}
                    onChange={(e) => pick(v.id, e.target.files?.[0])}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="surface mt-4 rounded-xl p-3">
        <div className="flex items-center gap-1.5">
          <Ruler size={15} className="text-brand-600" />
          <p className="text-[13px] font-bold text-ink-800 dark:text-ink-100">أطوال الحيوط</p>
        </div>
        <p className="mt-0.5 text-[11.5px] text-ink-400">
          اكتب طول كل حيطة بالمتر زي ما قستها. لو الحيطة المقابلة مختلفة، بنقفل الأوضة على المتوسط ونقولك.
        </p>
        <div className="mt-2 flex items-center gap-3 rounded-lg bg-ink-50 p-2 dark:bg-ink-800">
          <div className="w-40 shrink-0"><WallOrder room={built.room} /></div>
          <p className="text-[11px] leading-relaxed text-ink-500 dark:text-ink-300">
            الأرقام دي هي ترتيب الحيوط وإنت بتلف حوالين الأوضة. اكتب الطول في الخانة اللي بنفس الرقم.
          </p>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {activeLengths.map((_, i) => (
            <Field key={i} label={`الحيطة ${i + 1}`}>
              <NumberInput
                value={activeLengths[i]}
                step={0.05}
                min={1}
                max={20}
                suffix="م"
                onChange={(v) => {
                  const setter = shape === 'lshape' ? setLLens : setRectLens
                  setter((prev) => {
                    const next = [...prev]
                    next[i] = Math.max(1, Math.min(20, v))
                    return next
                  })
                }}
              />
            </Field>
          ))}
        </div>
        {shots.door && (
          <div className="mt-2 rounded-lg border border-ink-200 p-2 dark:border-ink-700">
            <p className="text-[11.5px] font-bold text-ink-600 dark:text-ink-200">الباب على أنهي حيطة؟</p>
            <div className="mt-1 grid grid-cols-3 gap-2">
              <Field label="الحيطة">
                <Select value={String(door.wall)} onChange={(v) => setDoor({ ...door, wall: Number(v) })}>
                  {activeLengths.map((_, i) => (
                    <option key={i} value={String(i)}>{`الحيطة ${i + 1}`}</option>
                  ))}
                </Select>
              </Field>
              <Field label="العرض"><NumberInput value={Math.round(door.width * 100)} step={5} min={60} max={200} suffix="سم" onChange={(v) => setDoor({ ...door, width: v / 100 })} /></Field>
              <Field label="الارتفاع"><NumberInput value={Math.round(door.height * 100)} step={5} min={180} max={260} suffix="سم" onChange={(v) => setDoor({ ...door, height: v / 100 })} /></Field>
            </div>
            <div className="mt-2">
              <Field label={`بعده عن أول الحيطة (الحيطة ${wallLens[door.wall]?.toFixed(2) ?? '—'} م)`}>
                <input
                  type="range" min={0}
                  max={Math.round(Math.max(0, (wallLens[door.wall] ?? 4) - door.width) * 100)}
                  step={5}
                  value={Math.round(clampOffset(door.offset, door.width, door.wall) * 100)}
                  onChange={(e) => setDoor({ ...door, offset: Number(e.target.value) / 100 })}
                  className="mb-1 w-full accent-brand-600"
                  data-scan-slider="door"
                />
                <NumberInput
                  value={Math.round(clampOffset(door.offset, door.width, door.wall) * 100)}
                  step={5} min={0} max={Math.round(Math.max(0, (wallLens[door.wall] ?? 4) - door.width) * 100)}
                  suffix="سم"
                  onChange={(v) => setDoor({ ...door, offset: v / 100 })}
                />
              </Field>
            </div>
          </div>
        )}
        {shots.window && (
          <div className="mt-2 rounded-lg border border-ink-200 p-2 dark:border-ink-700">
            <p className="text-[11.5px] font-bold text-ink-600 dark:text-ink-200">الشباك على أنهي حيطة؟</p>
            <div className="mt-1 grid grid-cols-3 gap-2">
              <Field label="الحيطة">
                <Select value={String(win.wall)} onChange={(v) => setWin({ ...win, wall: Number(v) })}>
                  {activeLengths.map((_, i) => (
                    <option key={i} value={String(i)}>{`الحيطة ${i + 1}`}</option>
                  ))}
                </Select>
              </Field>
              <Field label="العرض"><NumberInput value={Math.round(win.width * 100)} step={5} min={40} max={300} suffix="سم" onChange={(v) => setWin({ ...win, width: v / 100 })} /></Field>
              <Field label="الارتفاع"><NumberInput value={Math.round(win.height * 100)} step={5} min={40} max={220} suffix="سم" onChange={(v) => setWin({ ...win, height: v / 100 })} /></Field>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label={`بعده عن أول الحيطة (${wallLens[win.wall]?.toFixed(2) ?? '—'} م)`}>
                <input
                  type="range" min={0}
                  max={Math.round(Math.max(0, (wallLens[win.wall] ?? 4) - win.width) * 100)}
                  step={5}
                  value={Math.round(clampOffset(win.offset, win.width, win.wall) * 100)}
                  onChange={(e) => setWin({ ...win, offset: Number(e.target.value) / 100 })}
                  className="mb-1 w-full accent-brand-600"
                  data-scan-slider="window"
                />
                <NumberInput
                  value={Math.round(clampOffset(win.offset, win.width, win.wall) * 100)}
                  step={5} min={0} max={Math.round(Math.max(0, (wallLens[win.wall] ?? 4) - win.width) * 100)}
                  suffix="سم"
                  onChange={(v) => setWin({ ...win, offset: v / 100 })}
                />
              </Field>
              <Field label="ارتفاعه عن الأرض">
                <NumberInput value={Math.round(win.sill * 100)} step={5} min={0} max={160} suffix="سم" onChange={(v) => setWin({ ...win, sill: v / 100 })} />
              </Field>
            </div>
          </div>
        )}
        <div className="mt-2 rounded-lg bg-ink-50 px-2.5 py-2 text-[11.5px] dark:bg-ink-800">
          <span className="text-ink-500 dark:text-ink-300">الأوضة: </span>
          <span className="num font-extrabold text-ink-800 dark:text-ink-50">{built.room.width.toFixed(2)} × {built.room.depth.toFixed(2)} م</span>
          <span className="text-ink-400"> · </span>
          <span className="num font-bold text-ink-700 dark:text-ink-200">{fmtArea(built.room.width * built.room.depth)}</span>
          {built.averaged && (
            <p className="mt-1 flex items-start gap-1 font-semibold text-amber-700 dark:text-amber-300">
              <AlertTriangle size={12} className="mt-0.5 shrink-0" />
              الحيطة المقابلة فرقها {(built.mismatch * 100).toFixed(0)} سم — قفلناها على المتوسط.
            </p>
          )}
        </div>
      </div>

      <div className="surface mt-4 rounded-xl p-3">
        <Field label="اسم المشروع">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: أوضة نومي"
            className="h-10 w-full rounded-lg border border-ink-200 bg-white px-2 text-sm font-semibold text-ink-800 focus:border-brand-400 focus:outline-none dark:border-ink-600 dark:bg-ink-900 dark:text-ink-100"
          />
        </Field>
      </div>

      {error && <p className="mt-3 text-[12px] font-semibold text-red-600 dark:text-red-300">{error}</p>}

      <div className="mt-4">
        <Button className="w-full" disabled={!wallsDone || busy === 'create'} onClick={create}>
          {busy === 'create' ? t('common.loading') : wallsDone ? 'ابدأ التصميم' : `صوّر ${total - done} حيطة كمان`}
        </Button>
        {!wallsDone && <p className="mt-1.5 text-center text-[11px] text-ink-400">لازم صور الحيوط الأربعة قبل ما نبدأ.</p>}
      </div>
    </div>
  )
}
