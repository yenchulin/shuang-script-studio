import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/Button'
import Notice from '@/components/Notice'
import Panel from '@/components/Panel'
import { api } from '@/service/api'
import { session } from '@/service/session'

// Only follow in-app paths; "//host" would leave the site.
function safeNext(next: string | null): string {
  return next && /^\/(?![/\\])/.test(next) ? next : '/products'
}

export default function LoginView() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    session.token = password
    try {
      await api.auth.check()
      navigate(safeNext(params.get('next')), { replace: true })
    } catch {
      setError('密碼不正確')
      session.token = ''
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel padding="p-8" className="mx-auto my-[12vh] max-w-[360px]">
      <h1>Shuāng 腳本工作室</h1>
      <p className="text-muted">請輸入團隊共用密碼</p>
      <form onSubmit={submit}>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="密碼"
          autoFocus
        />
        {error && (
          <Notice tone="error" className="mt-[13px]">
            {error}
          </Notice>
        )}
        <Button variant="primary" className="mt-3 w-full justify-center" disabled={loading}>
          登入
        </Button>
      </form>
    </Panel>
  )
}
