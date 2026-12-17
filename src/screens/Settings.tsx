import { Download, LogOut, Moon, Sun, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BrandMark } from '../components/AppShell'
import { Badge, Button, Card, Field, Input, Modal, Segmented } from '../components/ui'
import { InstallCard } from '../components/InstallCard'
import { useTheme } from '../components/theme'
import { changePassword, updateUser } from '../lib/auth'
import { db } from '../lib/db'
import { t } from '../lib/i18n'
import { useSession } from '../lib/session'

export function Settings() {
  const { user, refresh, signOut } = useSession()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()
  const [name, setName] = useState(user?.name ?? '')
  const [saved, setSaved] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pw, setPw] = useState('')
  const [pwMsg, setPwMsg] = useState('')
  const [counts, setCounts] = useState({ projects: 0, furniture: 0 })

  useEffect(() => {
    if (!user) return
    void db.projects.where('userId').equals(user.id).count().then(async (projects) => {
      const list = await db.projects.where('userId').equals(user.id).toArray()
      setCounts({ projects, furniture: list.reduce((s, p) => s + p.design.furniture.length, 0) })
    })
  }, [user])

  const saveName = async () => {
    if (!user || !name.trim()) return
    await updateUser(user.id, { name: name.trim() })
    await refresh()
    setSaved(true)
    setTimeout(() => setSaved(false), 1600)
  }

  const exportData = async () => {
    if (!user) return
    const projects = await db.projects.where('userId').equals(user.id).toArray()
    const personal = await db.personalFurniture.where('userId').equals(user.id).toArray()
    const blob = new Blob([JSON.stringify({ user: { name: user.name, email: user.email }, projects, personal, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `rattibha-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const wipe = async () => {
    if (!user) return
    const projects = await db.projects.where('userId').equals(user.id).toArray()
    for (const p of projects) await db.versions.where('projectId').equals(p.id).delete()
    await db.projects.where('userId').equals(user.id).delete()
    await db.personalFurniture.where('userId').equals(user.id).delete()
    await db.users.delete(user.id)
    signOut()
    navigate('/')
  }

  const changePw = async () => {
    if (!user) return
    try {
      await changePassword(user.id, pw)
      setPw('')
      setPwMsg(t('settings.passwordChanged'))
    } catch {
      setPwMsg(t('auth.errWeak'))
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 dark:text-white">{t('settings.title')}</h1>

      <Card className="mt-5 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-extrabold text-white" style={{ backgroundColor: user?.avatarColor }}>
            {user?.name?.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <p className="text-[14px] font-bold text-ink-800 dark:text-ink-50">{user?.name}</p>
            <p className="text-[12px] text-ink-400" dir="ltr">{user?.email}</p>
          </div>
          <div className="ms-auto flex gap-2">
            <Badge tone="brand">{counts.projects} مشروع</Badge>
            <Badge tone="neutral">{counts.furniture} قطعة</Badge>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]">
          <Field label={t('settings.name')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <Button onClick={() => void saveName()}>{saved ? t('settings.saved') : t('common.save')}</Button>
          </div>
        </div>
      </Card>

      <Card className="mt-4 p-5">
        <p className="text-[13.5px] font-bold text-ink-800 dark:text-ink-50">{t('settings.theme')}</p>
        <div className="mt-2">
          <Segmented
            value={theme}
            onChange={(v) => setTheme(v)}
            options={[
              { value: 'light', label: <span className="inline-flex items-center gap-1"><Sun size={13} /> {t('settings.light')}</span> },
              { value: 'dark', label: <span className="inline-flex items-center gap-1"><Moon size={13} /> {t('settings.dark')}</span> },
            ]}
          />
        </div>

        <div className="mt-5 border-t border-ink-100 pt-4 dark:border-ink-700">
          <p className="text-[13.5px] font-bold text-ink-800 dark:text-ink-50">{t('settings.password')}</p>
          <div className="mt-2 flex gap-2">
            <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t('settings.newPassword')} dir="ltr" />
            <Button variant="secondary" onClick={() => void changePw()} disabled={pw.length < 6}>{t('settings.changePassword')}</Button>
          </div>
          {pwMsg && <p className="mt-1.5 text-[12px] font-semibold text-brand-700 dark:text-brand-300">{pwMsg}</p>}
        </div>
      </Card>

      <Card className="mt-4 p-5">
        <p className="text-[13.5px] font-bold text-ink-800 dark:text-ink-50">{t('settings.data')}</p>
        <p className="mt-1 text-[12px] leading-relaxed text-ink-400">
          كل حاجة محفوظة في IndexedDB على الجهاز ده. مفيش رفع لأي سيرفر.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void exportData()}><Download size={15} /> {t('settings.exportData')}</Button>
          <Button variant="ghost" onClick={() => { signOut(); navigate('/') }}><LogOut size={15} /> {t('settings.logout')}</Button>
          <Button variant="ghost" className="text-red-600 hover:bg-red-50 dark:text-red-400" onClick={() => setConfirmDelete(true)}><Trash2 size={15} /> {t('settings.deleteAccount')}</Button>
        </div>
      </Card>

      <div className="mt-4">
        <InstallCard />
      </div>

      <Card className="mt-4 p-5">
        <p className="text-[13.5px] font-bold text-ink-800 dark:text-ink-50">{t('settings.about')}</p>

        <div className="mt-3 flex items-center gap-3">
          <BrandMark size={44} />
          <div className="min-w-0">
            <p className="text-[14px] font-extrabold leading-tight text-ink-900 dark:text-white">رتّبها</p>
            <p className="num mt-0.5 text-[11.5px] text-ink-400">
              {t('settings.version')} 0.1.0 · المرحلة 2
            </p>
          </div>
        </div>

        <p className="mt-3 text-[12px] leading-relaxed text-ink-400">{t('settings.aboutText')}</p>

        <div className="mt-4 border-t border-ink-100 pt-3 dark:border-ink-700">
          <p className="text-[12.5px] text-ink-500 dark:text-ink-300">
            {t('settings.credit')}{' '}
            <span className="font-extrabold text-brand-700 dark:text-brand-300">{t('settings.creditName')}</span>
          </p>
          <p className="num mt-1 text-[11px] text-ink-400">© 2026 رتّبها</p>
        </div>
      </Card>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('settings.deleteAccount')}
        footer={<><Button variant="ghost" onClick={() => setConfirmDelete(false)}>{t('common.cancel')}</Button><Button variant="danger" onClick={() => void wipe()}>{t('common.delete')}</Button></>}
      >
        {t('settings.deleteWarn')}
      </Modal>
    </div>
  )
}
