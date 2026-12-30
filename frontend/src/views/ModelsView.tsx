import { Fragment, useEffect } from 'react'
import { Button, LinkButton } from '@/components/Button'
import Field from '@/components/Field'
import { Modal, ModalActions } from '@/components/Modal'
import Notice from '@/components/Notice'
import NumberInput from '@/components/NumberInput'
import PageHead from '@/components/PageHead'
import Panel from '@/components/Panel'
import Pill from '@/components/Pill'
import Spinner from '@/components/Spinner'
import TagToggle from '@/components/TagToggle'
import type { ModelProfile, ModelProfileInput, ModelStats, ModelTestResult } from '@/interface'
import { useAppDispatch, useAppSelector } from '@/store'
import {
  closeModelDraft,
  deleteModel,
  editModel,
  filterStats,
  newModel,
  openModelsPage,
  saveModel,
  setDefaultModel,
  testModel,
  toggleModelEnabled,
  updateModelDraft,
} from '@/store/modelsSlice'
import type { ModelDraft } from '@/types'
import { cx } from '@/utils'

// Common setups, so nobody has to remember base URLs.
const PRESETS: { label: string; values: Partial<ModelProfileInput> }[] = [
  { label: 'OpenAI', values: { provider: 'openai', base_url: '', api_key_env: 'OPENAI_API_KEY' } },
  { label: 'Claude（Anthropic）', values: { provider: 'anthropic', base_url: '', api_key_env: 'ANTHROPIC_API_KEY' } },
  {
    label: 'Gemini（OpenAI 相容）',
    values: {
      provider: 'openai',
      base_url: 'https://generativelanguage.googleapis.com/v1beta/openai/',
      api_key_env: 'GEMINI_API_KEY',
    },
  },
  {
    label: 'OpenRouter',
    values: { provider: 'openai', base_url: 'https://openrouter.ai/api/v1', api_key_env: 'OPENROUTER_API_KEY' },
  },
  {
    label: 'DeepSeek',
    values: { provider: 'openai', base_url: 'https://api.deepseek.com', api_key_env: 'DEEPSEEK_API_KEY' },
  },
  { label: 'Mock', values: { provider: 'mock', base_url: '', api_key_env: '', model: 'mock' } },
]

const MIN_DECIDED = 3 // reviewed scripts a model needs before it's compared

const pct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 100)}%`)
const secs = (ms: number | null | undefined) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)}s`)
const num = (v: number | null | undefined) => (v == null ? '—' : Math.round(v).toLocaleString())
const usd = (v: number | null | undefined) => (v == null ? '—' : v < 0.01 ? `$${v.toFixed(4)}` : `$${v.toFixed(3)}`)

export default function ModelsView() {
  const dispatch = useAppDispatch()
  const { profiles, providers, stats, statsTemplateId, tests, draft, saving } = useAppSelector((s) => s.models)
  const templates = useAppSelector((s) => s.settings.templates)

  const providerOf = (id: string) => providers.find((p) => p.id === id)
  const draftProvider = draft ? providerOf(draft.provider) : undefined
  const setDraft = (patch: Partial<ModelDraft>) => dispatch(updateModelDraft(patch))
  const closeDraft = () => dispatch(closeModelDraft())

  useEffect(() => {
    dispatch(openModelsPage())
  }, [dispatch])

  function remove(p: ModelProfile) {
    if (confirm(`刪除「${p.name}」？`)) dispatch(deleteModel(p.id))
  }

  // Highlight the best value per column among models with enough data
  function best(key: 'approval_rate' | 'clean_rate' | 'edited_rate', pick: (...v: number[]) => number): number | null {
    const vals = profiles
      .map((p) => stats[p.id])
      .filter((s) => s && s.approved + s.rejected >= MIN_DECIDED)
      .map((s) => s[key])
      .filter((v) => v != null)
    return vals.length < 2 ? null : pick(...vals)
  }
  const bestApproval = best('approval_rate', Math.max)
  const bestClean = best('clean_rate', Math.max)
  const bestEdited = best('edited_rate', Math.min)
  const bestClass = (value: number | null | undefined, top: number | null) =>
    cx(top != null && value === top && 'font-bold text-ok')

  return (
    <>
      <PageHead>
        <div>
          <h1>模型</h1>
          <p className="text-muted">新增、測試、比較不同的 AI 模型。產生腳本時可以一次選多個來比較。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statsTemplateId ?? ''}
            onChange={(e) => dispatch(filterStats(e.target.value ? Number(e.target.value) : null))}
            className="w-auto"
            title="只看某個模板的統計"
          >
            <option value="">所有模板</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <Button variant="primary" onClick={() => dispatch(newModel())}>
            ＋ 新增模型
          </Button>
        </div>
      </PageHead>

      <Panel padding="" className="overflow-x-auto">
        <table className="[&_td]:align-middle [&_th]:whitespace-nowrap">
          <thead>
            <tr>
              <th>模型</th>
              <th title="已產生的腳本數">產出</th>
              <th title="核准 ÷（核准＋退回）">核准率</th>
              <th title="產生時就沒有任何錯誤的比例">一次過關</th>
              <th title="被核准或退回前，有人手動修改過的比例（越低越好）">需要手改</th>
              <th>平均耗時</th>
              <th title="每支腳本平均 token（輸入 / 輸出）">Token</th>
              <th title="依你填的單價估算">每支成本</th>
              <th>常見退回原因</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {profiles.map((p) => {
              const s: ModelStats | undefined = stats[p.id]
              const t: ModelTestResult | 'running' | undefined = tests[p.id]
              return (
                <Fragment key={p.id}>
                  <tr className={cx(!p.enabled && '[&>td]:opacity-55')}>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong>{p.name}</strong>
                        {p.is_default && <Pill tone="ok">預設</Pill>}
                        {!p.enabled && <Pill>停用</Pill>}
                        {!p.key_configured && (
                          <Pill tone="err" title={`伺服器 .env 沒有 ${p.api_key_env}`}>
                            缺 API key
                          </Pill>
                        )}
                      </div>
                      <div className="text-xs text-muted">
                        {providerOf(p.provider)?.label ?? p.provider} · {p.model}
                      </div>
                    </td>
                    <td>
                      {s?.total ?? 0}
                      {!!s?.total && (
                        <div className="text-xs text-muted">
                          ✓{s.approved} ✕{s.rejected} ⋯{s.in_review}
                        </div>
                      )}
                    </td>
                    <td className={bestClass(s?.approval_rate, bestApproval)}>{pct(s?.approval_rate)}</td>
                    <td className={bestClass(s?.clean_rate, bestClean)}>{pct(s?.clean_rate)}</td>
                    <td className={bestClass(s?.edited_rate, bestEdited)}>{pct(s?.edited_rate)}</td>
                    <td>{secs(s?.avg_latency_ms)}</td>
                    <td className="text-xs">
                      {num(s?.avg_input_tokens)} / {num(s?.avg_output_tokens)}
                    </td>
                    <td>{usd(s?.est_cost_per_script_usd)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {s?.top_reject_tags.map(([tag, n]) => (
                          <Pill key={tag} tone="err">
                            {tag} {n}
                          </Pill>
                        ))}
                      </div>
                    </td>
                    <td className="space-x-1 text-right whitespace-nowrap">
                      <Button disabled={t === 'running'} onClick={() => dispatch(testModel(p.id))}>
                        {t === 'running' && <Spinner />}
                        測試
                      </Button>
                      <Button onClick={() => dispatch(editModel(p))}>編輯</Button>
                      {!p.is_default && p.enabled && (
                        <Button onClick={() => dispatch(setDefaultModel(p))}>設為預設</Button>
                      )}
                      {!p.is_default && (
                        <LinkButton onClick={() => dispatch(toggleModelEnabled(p))}>
                          {p.enabled ? '停用' : '啟用'}
                        </LinkButton>
                      )}
                      {!p.is_default && !p.script_count && <LinkButton onClick={() => remove(p)}>刪除</LinkButton>}
                    </td>
                  </tr>
                  {t && t !== 'running' && (
                    <tr>
                      <td colSpan={10} className="pt-0">
                        <Notice tone={t.ok ? 'ok' : 'error'}>
                          {t.ok ? '✓' : '✕'} {t.message}
                          {t.ok && (
                            <>
                              {' '}
                              · {secs(t.latency_ms)} · {t.input_tokens ?? '?'} / {t.output_tokens ?? '?'} tokens ·
                              範例：「
                              {t.sample?.title}」／{t.sample?.first_shot.on_screen_text || t.sample?.first_shot.visual}
                            </>
                          )}
                        </Notice>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
        <p className="px-4 py-2 text-xs text-muted">
          綠色 = 該欄表現最好（至少 {MIN_DECIDED} 支已審核才列入比較）。核准率會受審核人標準影響，樣本少時參考就好。
        </p>
      </Panel>

      {draft && (
        <Modal wide onDismiss={closeDraft}>
          <h2>{draft.id ? '編輯模型' : '新增模型'}</h2>

          {!draft.id && (
            <div className="mb-4">
              <span className="text-xs text-muted">快速套用</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {PRESETS.map((pr) => (
                  <TagToggle key={pr.label} onClick={() => setDraft(pr.values)}>
                    {pr.label}
                  </TagToggle>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-x-4 min-[901px]:grid-cols-2">
            <Field label="顯示名稱">
              <input
                value={draft.name}
                onChange={(e) => setDraft({ name: e.target.value })}
                placeholder="例如：GPT 正式版、Claude 試用"
              />
            </Field>
            <Field label="Provider">
              <select value={draft.provider} onChange={(e) => setDraft({ provider: e.target.value })}>
                {providers.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="模型名稱">
              <input
                value={draft.model}
                onChange={(e) => setDraft({ model: e.target.value })}
                placeholder={draftProvider?.model_hint}
              />
            </Field>
            <Field label="Base URL／區域">
              <input
                value={draft.base_url}
                onChange={(e) => setDraft({ base_url: e.target.value })}
                placeholder={draftProvider?.base_url_hint}
              />
            </Field>
            {draftProvider?.needs_api_key && (
              <Field label="API key 環境變數名稱">
                <input
                  value={draft.api_key_env}
                  onChange={(e) => setDraft({ api_key_env: e.target.value })}
                  placeholder="OPENAI_API_KEY"
                />
                <em className="mt-0.5 block text-xs text-muted not-italic">
                  金鑰本身寫在伺服器的 .env，不會存進資料庫，也不會出現在網頁上
                </em>
              </Field>
            )}
            <Field label="Temperature（留空 = 模型預設）">
              <NumberInput
                value={draft.temperature}
                onChange={(temperature) => setDraft({ temperature })}
                min="0"
                max="2"
                step="0.1"
              />
            </Field>
            <Field label="最大輸出 token">
              <NumberInput
                value={draft.max_tokens}
                onChange={(max_tokens) => setDraft({ max_tokens })}
                min="256"
                step="256"
              />
            </Field>
            <div>
              <span className="text-xs text-muted">單價（USD／每百萬 token，選填，用來估成本）</span>
              <div className="flex items-center gap-2">
                <NumberInput
                  value={draft.price_input_per_mtok}
                  onChange={(price_input_per_mtok) => setDraft({ price_input_per_mtok })}
                  min="0"
                  step="0.01"
                  placeholder="輸入"
                />
                <NumberInput
                  value={draft.price_output_per_mtok}
                  onChange={(price_output_per_mtok) => setDraft({ price_output_per_mtok })}
                  min="0"
                  step="0.01"
                  placeholder="輸出"
                />
              </div>
            </div>
          </div>
          <Field label="備註">
            <textarea
              value={draft.notes}
              onChange={(e) => setDraft({ notes: e.target.value })}
              rows={2}
              placeholder="例如：試用到月底、速度快但文案較硬"
            />
          </Field>

          <ModalActions>
            <Button onClick={closeDraft}>取消</Button>
            <Button variant="primary" disabled={saving || !draft.name.trim()} onClick={() => dispatch(saveModel())}>
              儲存
            </Button>
          </ModalActions>
        </Modal>
      )}
    </>
  )
}
