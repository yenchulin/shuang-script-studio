import { Fragment, useEffect, useState } from 'react'
import { Link, useBlocker } from 'react-router'
import { Button } from '@/components/Button'
import ConflictDialog from '@/components/ConflictDialog'
import Field from '@/components/Field'
import LegendItem from '@/components/LegendItem'
import { Modal, ModalActions } from '@/components/Modal'
import Notice from '@/components/Notice'
import PageHead from '@/components/PageHead'
import Panel from '@/components/Panel'
import Pill from '@/components/Pill'
import RejectDialog from '@/components/RejectDialog'
import ShotCard from '@/components/ShotCard'
import StatusBadge from '@/components/StatusBadge'
import type { RegenDraft } from '@/interface'
import { store, useAppDispatch, useAppSelector } from '@/store'
import { fetchConfig } from '@/store/configSlice'
import { fetchProfiles } from '@/store/modelsSlice'
import {
  addShot,
  approveScript,
  closeScript,
  commentScript,
  compareWithServer,
  discardEdits,
  dismissConflict,
  downloadScript,
  duplicateScript,
  loadLatest,
  markExported,
  moveShotUp,
  openScript,
  regenerateScript,
  rejectScript,
  removeShot,
  saveScript,
  setComment,
  setTitle,
  updateShot,
} from '@/store/scriptReviewSlice'
import { cx, shortDateTime } from '@/utils'

const ACTION_LABEL: Record<string, string> = { approve: '核准', reject: '退回', comment: '留言', export: '標記匯出' }

export default function ScriptReview({ id }: { id: number }) {
  const dispatch = useAppDispatch()
  const config = useAppSelector((s) => s.config.data)
  const models = useAppSelector((s) => s.models.profiles)
  const review = useAppSelector((s) => s.scriptReview)
  const { script, title, shots, dirty, busy, comment, assets, lineage, conflict, newerOnServer } = review
  const [showReject, setShowReject] = useState(false)
  const [regen, setRegen] = useState<RegenDraft | null>(null)

  useEffect(() => {
    dispatch(fetchConfig())
    dispatch(openScript(id))
    return () => {
      dispatch(closeScript())
    }
  }, [dispatch, id])

  // These run outside a render, so they read the store directly.
  const hasUnsavedEdits = () => store.getState().scriptReview.dirty
  useBlocker(() => hasUnsavedEdits() && !confirm('有未儲存的修改，確定離開？'))
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedEdits()) e.preventDefault()
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [])

  if (script?.id !== id) return null

  const readonly = script.status === 'approved' || script.status === 'exported'
  const totalSeconds = shots.reduce((a, s) => a + s.seconds, 0)
  const errorCount = script.error_count

  function openRegen(shotIdx: number | null) {
    setRegen({ shotIdx, instruction: '', modelId: null })
    dispatch(fetchProfiles())
  }

  function runRegen() {
    if (!regen) return
    if (dirty && !confirm('重新生成會以「已儲存」的版本為基礎，未儲存的修改不會帶入。繼續？')) return
    dispatch(regenerateScript(regen))
    setRegen(null)
  }

  // The keys matter: leaving a text field can flip `dirty` in the middle of a click. Without them React would
  // reuse the button under the cursor, and a click on「整支重寫」would land on「放棄修改」.
  let actions
  if (dirty) {
    actions = (
      <Fragment key="dirty">
        <Button onClick={() => dispatch(discardEdits())}>放棄修改</Button>
        <Button variant="primary" disabled={busy} onClick={() => dispatch(saveScript({}))}>
          儲存
        </Button>
      </Fragment>
    )
  } else if (!readonly) {
    actions = (
      <Fragment key="review">
        <Button disabled={busy} onClick={() => openRegen(null)}>
          ↻ 整支重寫
        </Button>
        <Button variant="danger" disabled={busy} onClick={() => setShowReject(true)}>
          退回
        </Button>
        <Button
          variant="ok"
          disabled={busy || errorCount > 0}
          title={errorCount ? '還有錯誤未修正' : ''}
          onClick={() => dispatch(approveScript())}
        >
          核准
        </Button>
      </Fragment>
    )
  } else {
    actions = (
      <Fragment key="readonly">
        <Button onClick={() => dispatch(duplicateScript())}>複製一版來改</Button>
        <Button onClick={() => dispatch(downloadScript('csv'))}>下載分鏡表 CSV</Button>
        <Button onClick={() => dispatch(downloadScript('prompts'))}>下載 AI 提示詞</Button>
        {script.status === 'approved' && (
          <Button variant="primary" onClick={() => dispatch(markExported())}>
            標記已匯出
          </Button>
        )}
      </Fragment>
    )
  }

  return (
    <>
      <PageHead>
        <div>
          <Link to={`/products/${script.product_id}`} className="text-xs">
            ← {script.product_name}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {readonly ? (
              <h1>{script.title}</h1>
            ) : (
              <input
                className="w-[min(520px,60vw)] text-[20px] font-bold"
                value={title}
                onChange={(e) => dispatch(setTitle(e.target.value))}
              />
            )}
            <StatusBadge status={script.status} />
          </div>
          <p className="text-xs text-muted">
            #{script.id} v{script.version}
            {script.last_editor && `（${script.last_editor} 最後修改）`} · {script.hook_variant} ·{' '}
            {script.template_name} ·{' '}
            <span className={cx(totalSeconds !== script.template_seconds && 'font-semibold text-err')}>
              {totalSeconds} / {script.template_seconds} 秒
            </span>{' '}
            · {script.model_profile_name || script.model_id}
            {!!script.latency_ms && `（${(script.latency_ms / 1000).toFixed(1)}s）`} · prompt {script.prompt_version}
            {script.instruction && ` · 指示：「${script.instruction}」`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </PageHead>

      <div className="grid grid-cols-[1fr_300px] items-start gap-4">
        <div>
          {script.issues
            .filter((i) => i.shot_idx == null)
            .map((i, n) => (
              <Notice key={n} tone={i.level}>
                {i.message}
              </Notice>
            ))}
          {newerOnServer ? (
            <Notice tone="error" className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {newerOnServer.last_editor || '其他人'} 剛修改了這支腳本（v{newerOnServer.version}），你的修改還沒儲存。
              </span>
              <Button onClick={() => dispatch(compareWithServer())}>比對差異</Button>
            </Notice>
          ) : (
            dirty && (
              <Notice tone="warning" className="mt-[13px]">
                有未儲存的修改，儲存後會重新檢查。
              </Notice>
            )
          )}

          {shots.map((s, n) => (
            <ShotCard
              key={n}
              shot={s}
              // Server issues describe the saved version; while editing, the live counters cover the rest.
              issues={dirty ? [] : script.issues.filter((i) => i.shot_idx === s.idx)}
              readonly={readonly}
              charsPerSecond={config?.vo_chars_per_second ?? 4.5}
              textMax={config?.on_screen_text_max_chars ?? 16}
              assets={assets}
              busy={busy}
              onChange={(patch) => dispatch(updateShot({ index: n, patch }))}
              onRegenerate={() => openRegen(s.idx)}
              onRemove={() => dispatch(removeShot(n))}
              onMoveUp={() => dispatch(moveShotUp(n))}
            />
          ))}
          {!readonly && <Button onClick={() => dispatch(addShot())}>＋ 新增鏡頭</Button>}
        </div>

        <aside className="grid gap-4">
          <Panel className="text-xs">
            <LegendItem color="bg-info">AI 生成</LegendItem>
            <LegendItem color="bg-warn">實拍（人物穿著）</LegendItem>
            <LegendItem color="bg-muted">程式套版</LegendItem>
          </Panel>

          <Panel>
            <h3>審核紀錄</h3>
            {script.reviews.map((r) => (
              <div key={r.id} className="border-b border-line py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{ACTION_LABEL[r.action] ?? r.action}</strong>
                  <span className="text-xs text-muted">
                    {r.reviewer || '匿名'} · {shortDateTime(r.created_at)}
                  </span>
                </div>
                {r.reason_tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {r.reason_tags.map((t) => (
                      <Pill key={t} tone="err">
                        {t}
                      </Pill>
                    ))}
                  </div>
                )}
                {r.note && <div className="text-xs">{r.note}</div>}
              </div>
            ))}
            {!script.reviews.length && <p className="text-xs text-muted">還沒有紀錄</p>}
            <textarea
              value={comment}
              onChange={(e) => dispatch(setComment(e.target.value))}
              placeholder="留言給團隊…"
              rows={2}
              className="mt-2"
            />
            <Button className="mt-1.5" disabled={!comment.trim()} onClick={() => dispatch(commentScript())}>
              留言
            </Button>
          </Panel>

          {lineage.length > 1 && (
            <Panel>
              <h3>版本關係</h3>
              {lineage.map((l) => (
                <Link
                  key={l.id}
                  to={`/scripts/${l.id}`}
                  className={cx(
                    'flex items-center gap-1.5 py-1 text-[13px]',
                    l.id === script.id && 'font-bold text-ink',
                  )}
                >
                  #{l.id} {l.title} <StatusBadge status={l.status} />
                </Link>
              ))}
            </Panel>
          )}
        </aside>
      </div>

      {conflict && (
        <ConflictDialog
          message={conflict.message}
          current={conflict.current}
          mine={conflict.mine}
          onLoadLatest={() => dispatch(loadLatest())}
          onOverwrite={() => dispatch(saveScript({ baseVersion: conflict.current.version }))}
          onCancel={() => dispatch(dismissConflict())}
        />
      )}

      {showReject && (
        <RejectDialog
          tags={config?.reject_tags ?? []}
          onCancel={() => setShowReject(false)}
          onSubmit={(tags, note) => {
            setShowReject(false)
            dispatch(rejectScript({ tags, note }))
          }}
        />
      )}

      {regen && (
        <Modal onDismiss={() => setRegen(null)}>
          <h2>{regen.shotIdx ? `重寫第 ${regen.shotIdx} 個鏡頭` : '整支重寫'}</h2>
          <p className="text-xs text-muted">會產生一個新版本，原版本保留。</p>
          <textarea
            value={regen.instruction}
            onChange={(e) => setRegen({ ...regen, instruction: e.target.value })}
            rows={3}
            placeholder="告訴 AI 要怎麼改，例如：更口語一點、改成通勤情境"
          />
          <Field label="用哪個模型" margin="mt-2.5 mb-3">
            <select
              value={regen.modelId ?? ''}
              onChange={(e) => setRegen({ ...regen, modelId: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">同一個模型（{script.model_profile_name || script.model_id}）</option>
              {models
                .filter((m) => m.enabled && m.id !== script.model_profile_id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </Field>
          <ModalActions>
            <Button onClick={() => setRegen(null)}>取消</Button>
            <Button variant="primary" onClick={runRegen}>
              產生
            </Button>
          </ModalActions>
        </Modal>
      )}
    </>
  )
}
