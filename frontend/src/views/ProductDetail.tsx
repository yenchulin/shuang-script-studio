import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/Button'
import Empty from '@/components/Empty'
import Field from '@/components/Field'
import IssueCounts from '@/components/IssueCounts'
import PageHead from '@/components/PageHead'
import Panel from '@/components/Panel'
import Spinner from '@/components/Spinner'
import StatusBadge from '@/components/StatusBadge'
import TagToggle from '@/components/TagToggle'
import { useAppDispatch, useAppSelector } from '@/store'
import { fetchConfig } from '@/store/configSlice'
import { fetchProfiles } from '@/store/modelsSlice'
import { fetchProduct, openAsset, uploadAsset } from '@/store/productsSlice'
import { MAX_COMPARE, generateScripts, openProductScripts, toggleCompare } from '@/store/scriptsSlice'
import { fetchTemplates } from '@/store/settingsSlice'
import { showToast } from '@/store/uiSlice'
import { shortDateTime } from '@/utils'

export default function ProductDetail({ id }: { id: number }) {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const config = useAppSelector((s) => s.config.data)
  const product = useAppSelector((s) => (s.products.current?.id === id ? s.products.current : null))
  const uploading = useAppSelector((s) => s.products.uploading)
  const templates = useAppSelector((s) => s.settings.templates)
  const profiles = useAppSelector((s) => s.models.profiles)
  const scripts = useAppSelector((s) => s.scripts.productScripts)
  const compareIds = useAppSelector((s) => s.scripts.compareIds)
  const generating = useAppSelector((s) => s.scripts.generatingFor.includes(id))

  const [statusFilter, setStatusFilter] = useState('')
  // Generate form. null = not chosen yet, use the default.
  const [chosenTemplate, setTemplateId] = useState<number | null>(null)
  const [chosenModels, setModelIds] = useState<number[] | null>(null)
  const [count, setCount] = useState(3)
  const [hooks, setHooks] = useState<string[]>([])
  const [instruction, setInstruction] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const usableModels = profiles.filter((m) => m.enabled)
  const templateId = chosenTemplate ?? templates[0]?.id ?? 0
  const modelIds = chosenModels ?? usableModels.filter((m) => m.is_default).map((m) => m.id)
  const totalCalls = count * Math.max(modelIds.length, 1)
  const filtered = statusFilter ? scripts.filter((s) => s.status === statusFilter) : scripts
  const templateName = (tid: number) => templates.find((t) => t.id === tid)?.name ?? `#${tid}`

  useEffect(() => {
    dispatch(fetchConfig())
    dispatch(fetchProduct(id))
    dispatch(fetchTemplates())
    dispatch(fetchProfiles())
    dispatch(openProductScripts(id))
  }, [dispatch, id])

  const warn = (message: string) => dispatch(showToast({ message, kind: 'err' }))

  function toggleModel(mid: number) {
    if (modelIds.includes(mid)) setModelIds(modelIds.filter((x) => x !== mid))
    else if (modelIds.length < MAX_COMPARE) setModelIds([...modelIds, mid])
    else warn(`一次最多比較 ${MAX_COMPARE} 個模型`)
  }

  function toggleHook(h: string) {
    setHooks(hooks.includes(h) ? hooks.filter((x) => x !== h) : [...hooks, h])
  }

  function onToggleCompare(sid: number) {
    if (!compareIds.includes(sid) && compareIds.length >= MAX_COMPARE) warn(`最多比較 ${MAX_COMPARE} 個版本`)
    else dispatch(toggleCompare(sid))
  }

  function generate() {
    dispatch(generateScripts({ productId: id, template_id: templateId, count, hooks, instruction, models: modelIds }))
  }

  function onUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) dispatch(uploadAsset({ productId: id, file }))
    e.target.value = '' // so the same file can be picked again
  }

  if (!product) return null

  return (
    <>
      <PageHead>
        <div>
          <Link to="/products" className="text-xs">
            ← 產品
          </Link>
          <h1>{product.name}</h1>
          <p className="text-muted">
            {product.sku} · {product.series} · {product.price ? `NT$${product.price}` : '未定價'}
          </p>
        </div>
        <Button onClick={() => navigate(`/products/${product.id}/edit`)}>編輯產品資料</Button>
      </PageHead>

      <div className="grid gap-4 min-[901px]:grid-cols-[320px_1fr] min-[901px]:items-start">
        <div className="grid gap-4">
          <Panel>
            <h2>產生腳本</h2>
            <Field label="模板">
              <select value={templateId} onChange={(e) => setTemplateId(Number(e.target.value))}>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}（{t.total_seconds} 秒）
                  </option>
                ))}
              </select>
            </Field>
            <div>
              <span className="text-xs text-muted">模型（選多個會各產生一組，方便比較）</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {usableModels.map((m) => (
                  <TagToggle
                    key={m.id}
                    on={modelIds.includes(m.id)}
                    title={m.key_configured ? m.model : `伺服器缺 ${m.api_key_env}`}
                    onClick={() => toggleModel(m.id)}
                  >
                    {m.name}
                    {!m.key_configured && ' ⚠'}
                  </TagToggle>
                ))}
              </div>
              <Link to="/models" className="text-xs">
                管理模型 →
              </Link>
            </div>
            <Field label="每個模型產生幾版">
              <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            <div>
              <span className="text-xs text-muted">開場類型（不選則自動輪流）</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {config?.hook_variants.map((h) => (
                  <TagToggle key={h} on={hooks.includes(h)} onClick={() => toggleHook(h)}>
                    {h}
                  </TagToggle>
                ))}
              </div>
            </div>
            <Field label="額外指示（選填）">
              <textarea
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="例如：強調夏天悶熱、針對上班族"
              />
            </Field>
            <Button
              variant="primary"
              className="w-full justify-center"
              disabled={generating || !templateId}
              onClick={generate}
            >
              {generating && <Spinner />}
              {generating ? '生成中…' : `產生腳本（${totalCalls} 次呼叫）`}
            </Button>
          </Panel>

          <Panel>
            <h3>產品依據</h3>
            <p className="text-xs">
              <span className="text-muted">賣點：</span>
              {product.selling_points.join('、') || '—'}
            </p>
            <p className="text-xs">
              <span className="text-muted">事實：</span>
              {product.facts.join('、') || '—'}
            </p>
            <p className="text-xs">
              <span className="text-muted">情境：</span>
              {product.target_scenarios.join('、') || '—'}
            </p>
            <p className="text-xs">
              <span className="text-muted">禁用：</span>
              {product.forbidden_claims.join('、') || '—'}
            </p>
            <h3 className="mt-3">素材</h3>
            <div className="flex flex-wrap gap-1">
              {product.assets.map((a) => (
                <TagToggle key={a} onClick={() => dispatch(openAsset({ productId: id, key: a }))}>
                  {a.split('/').pop()}
                </TagToggle>
              ))}
              {!product.assets.length && <span className="text-xs text-muted">尚無素材</span>}
            </div>
            {config?.s3_enabled && (
              <>
                <input ref={fileInput} type="file" accept="image/*,video/*" hidden onChange={onUpload} />
                <Button className="mt-2" disabled={uploading} onClick={() => fileInput.current?.click()}>
                  {uploading && <Spinner />}
                  上傳到 S3
                </Button>
              </>
            )}
          </Panel>
        </div>

        <Panel padding="">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mb-0">版本</h2>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto">
                <option value="">全部</option>
                <option value="in_review">待審</option>
                <option value="approved">核准</option>
                <option value="rejected">退回</option>
                <option value="exported">已匯出</option>
              </select>
            </div>
            <Button disabled={compareIds.length < 2} onClick={() => navigate(`/compare?ids=${compareIds.join(',')}`)}>
              並排比較（{compareIds.length}）
            </Button>
          </div>
          <table>
            <thead>
              <tr>
                <th className="w-8" />
                <th>標題</th>
                <th>開場</th>
                <th>模型</th>
                <th>模板</th>
                <th>檢查</th>
                <th>狀態</th>
                <th>時間</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr
                  key={s.id}
                  className="cursor-pointer hover:[&>td]:bg-accent-soft"
                  onClick={() => navigate(`/scripts/${s.id}`)}
                >
                  <td onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={compareIds.includes(s.id)} onChange={() => onToggleCompare(s.id)} />
                  </td>
                  <td>
                    {s.title} {s.parent_id && <span className="text-xs text-muted">（改自 #{s.parent_id}）</span>}
                    {s.edited && <span className="text-xs text-muted">· 已手改</span>}
                  </td>
                  <td>{s.hook_variant}</td>
                  <td className="text-xs">{s.model_profile_name || s.model_id || '—'}</td>
                  <td className="text-xs">{templateName(s.template_id)}</td>
                  <td>
                    <IssueCounts errors={s.error_count} warnings={s.warning_count} showPass />
                  </td>
                  <td>
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="text-xs text-muted">{shortDateTime(s.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <Empty>還沒有腳本，從左邊產生第一批</Empty>}
        </Panel>
      </div>
    </>
  )
}
