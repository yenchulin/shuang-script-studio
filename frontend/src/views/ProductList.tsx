import { useEffect, useRef, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/Button'
import Empty from '@/components/Empty'
import PageHead from '@/components/PageHead'
import Panel from '@/components/Panel'
import Pill from '@/components/Pill'
import Spinner from '@/components/Spinner'
import { STATUS_TONE } from '@/components/StatusBadge'
import { useAppDispatch, useAppSelector } from '@/store'
import { fetchConfig } from '@/store/configSlice'
import { fetchProducts, importProducts } from '@/store/productsSlice'
import type { ScriptStatus } from '@/types'

const COUNT_LABELS: [ScriptStatus, string][] = [
  ['in_review', '待審'],
  ['approved', '核准'],
  ['exported', '匯出'],
  ['rejected', '退回'],
]

export default function ProductList() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { items: products, loading } = useAppSelector((s) => s.products)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    dispatch(fetchProducts())
    dispatch(fetchConfig())
  }, [dispatch])

  function onImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) dispatch(importProducts(file))
    e.target.value = '' // so the same file can be picked again
  }

  return (
    <>
      <PageHead>
        <div>
          <h1>產品</h1>
          <p className="text-muted">選一個產品來產生腳本</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileInput} type="file" accept=".csv" hidden onChange={onImport} />
          <Button
            title="欄位：sku,name,series,price,selling_points,facts,target_scenarios,forbidden_claims,assets（清單用 | 分隔）"
            onClick={() => fileInput.current?.click()}
          >
            匯入 CSV
          </Button>
          <Button variant="primary" onClick={() => navigate('/products/new')}>
            ＋ 新增產品
          </Button>
        </div>
      </PageHead>

      <Panel padding="">
        <table>
          <thead>
            <tr>
              <th>SKU</th>
              <th>名稱</th>
              <th>系列</th>
              <th>價格</th>
              <th>賣點</th>
              <th>腳本</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr
                key={p.id}
                className="cursor-pointer hover:[&>td]:bg-accent-soft"
                onClick={() => navigate(`/products/${p.id}`)}
              >
                <td className="text-muted">{p.sku}</td>
                <td>
                  <strong>{p.name}</strong>
                </td>
                <td>{p.series}</td>
                <td>{p.price ? `NT$${p.price}` : '—'}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {p.selling_points.map((s, n) => (
                      <Pill key={n}>{s}</Pill>
                    ))}
                  </div>
                </td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {COUNT_LABELS.map(
                      ([status, label]) =>
                        !!p.status_counts[status] && (
                          <Pill key={status} tone={STATUS_TONE[status]}>
                            {label} {p.status_counts[status]}
                          </Pill>
                        ),
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !products.length && <Empty>還沒有產品，先新增或匯入 CSV</Empty>}
        {loading && (
          <Empty>
            <Spinner />
          </Empty>
        )}
      </Panel>
    </>
  )
}
