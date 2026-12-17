import { ArrowLeft, Download, Home } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { DesignScene, defaultView, type CamView } from '../components/CompareScene'
import { FloorPlan } from '../components/FloorPlan'
import { Badge, Button, Spinner } from '../components/ui'
import { analyze } from '../lib/analysis'
import { db } from '../lib/db'
import { fmtArea, uid } from '../lib/geometry'
import { decodeShare, type SharePayload } from '../lib/share'
import { useSession } from '../lib/session'

/** A design someone sent as a link: no account needed to look at it. */
export function ShareView() {
  const { token = '' } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const { user } = useSession()
  const [payload, setPayload] = useState<SharePayload | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'bad'>('loading')
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    let alive = true
    decodeShare(token).then((p) => {
      if (!alive) return
      setPayload(p)
      setState(p ? 'ok' : 'bad')
    })
    return () => { alive = false }
  }, [token])

  const [view, setView] = useState<CamView | null>(null)
  const onMove = useCallback((v: CamView) => setView(v), [])
  const cam = view ?? (payload ? defaultView(payload.room) : null)

  const open = async () => {
    if (!payload) return
    if (!user) {
      navigate('/auth', { state: { from: `/s/${token}` } })
      return
    }
    setImporting(true)
    try {
      const now = Date.now()
      const project = {
        id: uid('prj'),
        userId: user.id,
        name: `${payload.name} (مشاركة)`,
        description: '',
        createdAt: now,
        updatedAt: now,
        room: JSON.parse(JSON.stringify(payload.room)),
        design: JSON.parse(JSON.stringify(payload.design)),
        baseline: JSON.parse(JSON.stringify(payload.design)),
      }
      await db.projects.add(project as never)
      navigate(`/app/p/${project.id}`)
    } catch {
      setImporting(false)
    }
  }

  if (state === 'loading') {
    return <div className="flex min-h-[70vh] items-center justify-center text-ink-400"><Spinner /></div>
  }

  if (state === 'bad' || !payload || !cam) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-[15px] font-extrabold text-ink-800 dark:text-white">اللينك مش مظبوط</p>
        <p className="mt-1 text-[12.5px] text-ink-500 dark:text-ink-300">
          ممكن اللينك اتقطع وهو بيتنسخ. اطلب من صاحب التصميم يبعته تاني.
        </p>
        <Button className="mt-4" onClick={() => navigate('/')}><Home size={14} /> الصفحة الرئيسية</Button>
      </div>
    )
  }

  const result = analyze({
    id: 'share', userId: '', name: payload.name, description: '',
    createdAt: 0, updatedAt: 0,
    room: payload.room, design: payload.design, baseline: payload.design,
  })
  const items = payload.design.furniture.filter((f) => !f.hidden)

  return (
    <div className="min-h-screen bg-sand-50 pb-10 dark:bg-ink-900">
      <header className="flex h-14 items-center justify-between border-b border-ink-100 bg-white px-3 dark:border-ink-700 dark:bg-ink-900">
        <div className="flex items-center gap-2">
          <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="رتّبها" className="h-7 w-7 rounded-lg" />
          <span className="text-[14px] font-extrabold text-ink-900 dark:text-white">{payload.name}</span>
          <Badge tone="brand">مشاركة</Badge>
        </div>
        <Button size="sm" variant="secondary" onClick={() => navigate('/')}>
          <ArrowLeft size={14} /> رتّبها
        </Button>
      </header>

      <div className="mx-auto max-w-3xl px-3 pt-3">
        <div className="surface overflow-hidden rounded-2xl">
          <div className="h-[280px] bg-[#F1EBDF] sm:h-[360px]">
            <DesignScene room={payload.room} design={payload.design} view={cam} onMove={onMove} id="share" />
          </div>
          <div className="grid grid-cols-3 gap-2 border-t border-ink-100 p-3 text-center dark:border-ink-700">
            <div>
              <p className="text-[10.5px] font-bold text-ink-400">مساحة الأرض</p>
              <p className="num text-[14px] font-extrabold text-ink-800 dark:text-white">{fmtArea(result.floorArea)}</p>
            </div>
            <div>
              <p className="text-[10.5px] font-bold text-ink-400">الأثاث</p>
              <p className="num text-[14px] font-extrabold text-ink-800 dark:text-white">{items.length} قطعة</p>
            </div>
            <div>
              <p className="text-[10.5px] font-bold text-ink-400">نسبة الاستغلال</p>
              <p className="num text-[14px] font-extrabold text-ink-800 dark:text-white">{result.utilization.toFixed(0)}%</p>
            </div>
          </div>
        </div>

        <div className="surface mt-3 rounded-2xl p-3">
          <p className="mb-1 text-[12px] font-bold text-ink-600 dark:text-ink-200">المخطط</p>
          <FloorPlan room={payload.room} design={payload.design} className="mx-auto h-52" fill="#FBF8F1" />
        </div>

        <div className="mt-3 flex flex-col items-center gap-2">
          <Button onClick={open} disabled={importing}>
            <Download size={14} /> {importing ? '…' : user ? 'انسخ التصميم عندي' : 'سجّل دخول عشان تنسخه'}
          </Button>
          <p className="text-center text-[11px] text-ink-400">
            التصميم جاي جوه اللينك نفسه، من غير أي سيرفر. لما تنسخه، بيبقى مشروع على جهازك تقدر تعدّله.
          </p>
        </div>
      </div>
    </div>
  )
}
