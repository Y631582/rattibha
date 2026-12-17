import { AlertTriangle, ArrowRight, Camera, Check, Image as ImageIcon, Ruler } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Field, NumberInput, Select } from '../components/ui'
import { db } from '../lib/db'
import { fmtArea, roomPolygon, wallsOf } from '../lib/geometry'
import { t } from '../lib/i18n'
import { newProject } from '../lib/project'
import type { Opening } from '../lib/types'
import { analysePhoto, readPhoto, REQUIRED_VIEWS, roomFromWalls, SCAN_VIEWS, shrinkPhoto, type PhotoCheck } from '../lib/scan'
import { useSession } from '../lib/session'
import { uid } from '../lib/geometry'

type Shot = { dataUrl: string; thumb: string; check: PhotoCheck }

export function Scan() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [shots, setShots] = useState<Record<string, Shot>>({})
  const [lengths, setLengths] = useState<[number, number, number, number]>([4, 4.5, 4, 4.5])
  const [door, setDoor] = useState({ wall: 0, width: 0.9, height: 2.1 })
  const [win, setWin] = useState({ wall: 2, width: 1.2, height: 1.3, sill: 0.9 })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const inputs = useRef<Record<string, HTMLInputElement | null>>({})

  const done = REQUIRED_VIEWS.filter((v) => shots[v.id]).length
  const wallsDone = REQUIRED_VIEWS.every((v) => shots[v.id])
  const built = useMemo(() => roomFromWalls({ lengths }), [lengths])
  const total = REQUIRED_VIEWS.length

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
          offset: Math.max(0, (wall.length - door.width) / 2),
          width: door.width, height: door.height, sill: 0,
        })
      }
      if (shots.window) {
        const wall = walls[win.wall]
        if (wall) room.openings.push({
          id: uid('opn'), wallIndex: win.wall, type: 'window',
          offset: Math.max(0, (wall.length - win.width) / 2),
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

      <div className="mt-4 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-700">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>
        <span className="num text-[12px] font-extrabold text-ink-600 dark:text-ink-200">{done} / {total}</span>
      </div>

      <div className="mt-4 space-y-2">
        {SCAN_VIEWS.map((v) => {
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
        <div className="mt-2 grid grid-cols-2 gap-2">
          {['الحيطة 1', 'الحيطة 2', 'الحيطة 3', 'الحيطة 4'].map((label, i) => (
            <Field key={label} label={label}>
              <NumberInput
                value={lengths[i]}
                step={0.05}
                min={1}
                max={20}
                suffix="م"
                onChange={(v) => setLengths((prev) => {
                  const next = [...prev] as [number, number, number, number]
                  next[i] = Math.max(1, Math.min(20, v))
                  return next
                })}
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
                  {['الحيطة 1', 'الحيطة 2', 'الحيطة 3', 'الحيطة 4'].map((l, i) => (
                    <option key={l} value={String(i)}>{l}</option>
                  ))}
                </Select>
              </Field>
              <Field label="العرض"><NumberInput value={Math.round(door.width * 100)} step={5} min={60} max={200} suffix="سم" onChange={(v) => setDoor({ ...door, width: v / 100 })} /></Field>
              <Field label="الارتفاع"><NumberInput value={Math.round(door.height * 100)} step={5} min={180} max={260} suffix="سم" onChange={(v) => setDoor({ ...door, height: v / 100 })} /></Field>
            </div>
          </div>
        )}
        {shots.window && (
          <div className="mt-2 rounded-lg border border-ink-200 p-2 dark:border-ink-700">
            <p className="text-[11.5px] font-bold text-ink-600 dark:text-ink-200">الشباك على أنهي حيطة؟</p>
            <div className="mt-1 grid grid-cols-3 gap-2">
              <Field label="الحيطة">
                <Select value={String(win.wall)} onChange={(v) => setWin({ ...win, wall: Number(v) })}>
                  {['الحيطة 1', 'الحيطة 2', 'الحيطة 3', 'الحيطة 4'].map((l, i) => (
                    <option key={l} value={String(i)}>{l}</option>
                  ))}
                </Select>
              </Field>
              <Field label="العرض"><NumberInput value={Math.round(win.width * 100)} step={5} min={40} max={300} suffix="سم" onChange={(v) => setWin({ ...win, width: v / 100 })} /></Field>
              <Field label="الارتفاع"><NumberInput value={Math.round(win.height * 100)} step={5} min={40} max={220} suffix="سم" onChange={(v) => setWin({ ...win, height: v / 100 })} /></Field>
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
