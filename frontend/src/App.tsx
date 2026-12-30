import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { pillClass } from './components/Pill'
import { session } from './service/session'
import { useAppDispatch, useAppSelector } from './store'
import { fetchConfig } from './store/configSlice'
import { cx } from './utils'

const NAV = [
  ['/products', '產品'],
  ['/queue', '審核佇列'],
  ['/models', '模型'],
  ['/settings', '品牌與模板'],
]

export default function App() {
  const { pathname } = useLocation()
  const dispatch = useAppDispatch()
  const defaultModel = useAppSelector((s) => s.config.data?.default_model)
  const toast = useAppSelector((s) => s.ui.toast)
  const [reviewer, setReviewer] = useState(session.reviewer)

  useEffect(() => {
    dispatch(fetchConfig())
  }, [dispatch])

  const isMock = defaultModel?.provider === 'mock'

  return (
    <>
      {pathname !== '/login' && (
        <header className="sticky top-0 z-10 flex items-center gap-6 border-b border-line bg-panel px-6 py-3">
          <Link to="/products" className="text-[16px] font-bold text-ink">
            Shuāng <span className="ml-1 font-normal text-muted">腳本工作室</span>
          </Link>
          <nav className="flex gap-4">
            {NAV.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end
                className={({ isActive }) =>
                  cx(
                    'border-b-2 py-1',
                    isActive ? 'border-accent text-ink no-underline' : 'border-transparent text-muted',
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex-1" />
          {defaultModel && (
            <Link
              to="/models"
              className={pillClass(isMock ? 'warn' : 'default')}
              title={isMock ? '預設模型是 Mock，產出為假資料' : '預設模型'}
            >
              預設：{defaultModel.name}
            </Link>
          )}
          <label className="flex items-center gap-1.5 text-xs text-muted">
            審核人
            <input
              className="w-[110px]"
              value={reviewer}
              placeholder="你的名字"
              onChange={(e) => {
                setReviewer(e.target.value)
                session.reviewer = e.target.value.trim()
              }}
            />
          </label>
        </header>
      )}
      <main className="mx-auto max-w-[1280px] p-6">
        <Outlet />
      </main>
      {toast && (
        <div
          className={cx(
            'fixed bottom-6 left-1/2 z-100 max-w-[80vw] -translate-x-1/2 rounded-lg px-4.5 py-2.5 text-white shadow-[0_6px_20px_rgba(0,0,0,.15)]',
            toast.kind === 'err' ? 'bg-err' : 'bg-ink',
          )}
        >
          {toast.message}
        </div>
      )}
    </>
  )
}
