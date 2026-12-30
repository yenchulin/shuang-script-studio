import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import Empty from '@/components/Empty'
import IssueCounts from '@/components/IssueCounts'
import PageHead from '@/components/PageHead'
import Panel from '@/components/Panel'
import StatusBadge from '@/components/StatusBadge'
import { useAppDispatch, useAppSelector } from '@/store'
import { fetchQueue } from '@/store/scriptsSlice'
import { shortDateTime } from '@/utils'

export default function ReviewQueue() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('in_review')
  const dispatch = useAppDispatch()
  const scripts = useAppSelector((s) => s.scripts.queue)
  const products = useAppSelector((s) => s.products.items)
  const productName = (id: number) => products.find((p) => p.id === id)?.name ?? id

  useEffect(() => {
    dispatch(fetchQueue(status))
  }, [dispatch, status])

  return (
    <>
      <PageHead>
        <div>
          <h1>審核佇列</h1>
          <p className="text-muted">所有產品的腳本</p>
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto">
          <option value="in_review">待審</option>
          <option value="approved">核准</option>
          <option value="rejected">退回</option>
          <option value="exported">已匯出</option>
          <option value="">全部</option>
        </select>
      </PageHead>
      <Panel padding="">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>產品</th>
              <th>標題</th>
              <th>開場</th>
              <th>模型</th>
              <th>檢查</th>
              <th>狀態</th>
              <th>更新</th>
            </tr>
          </thead>
          <tbody>
            {scripts.map((s) => (
              <tr
                key={s.id}
                className="cursor-pointer hover:[&>td]:bg-accent-soft"
                onClick={() => navigate(`/scripts/${s.id}`)}
              >
                <td className="text-muted">{s.id}</td>
                <td>{productName(s.product_id)}</td>
                <td>{s.title}</td>
                <td>{s.hook_variant}</td>
                <td className="text-xs">{s.model_profile_name || s.model_id || '—'}</td>
                <td>
                  <IssueCounts errors={s.error_count} warnings={s.warning_count} showPass />
                </td>
                <td>
                  <StatusBadge status={s.status} />
                </td>
                <td className="text-xs text-muted">{shortDateTime(s.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!scripts.length && <Empty>這裡沒有腳本</Empty>}
      </Panel>
    </>
  )
}
