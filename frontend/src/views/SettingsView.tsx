import { useEffect } from 'react'
import { Button, LinkButton } from '@/components/Button'
import Field from '@/components/Field'
import ListInput from '@/components/ListInput'
import NumberInput from '@/components/NumberInput'
import PageHead from '@/components/PageHead'
import Panel from '@/components/Panel'
import type { Beat, BrandGuide, VideoTemplate } from '@/interface'
import { useAppDispatch, useAppSelector } from '@/store'
import {
  addBeat,
  closeTemplateDraft,
  deleteTemplate,
  editTemplate,
  newTemplate,
  openSettingsPage,
  removeBeat,
  saveBrand,
  saveTemplate,
  updateBeat,
  updateBrand,
  updateTemplateDraft,
} from '@/store/settingsSlice'
import type { TemplateDraft } from '@/types'

export default function SettingsView() {
  const dispatch = useAppDispatch()
  const { brand, templates, draft } = useAppSelector((s) => s.settings)

  const setBrand = (patch: Partial<BrandGuide>) => dispatch(updateBrand(patch))
  const setDraft = (patch: Partial<TemplateDraft>) => dispatch(updateTemplateDraft(patch))
  const setBeat = (index: number, patch: Partial<Beat>) => dispatch(updateBeat({ index, patch }))

  useEffect(() => {
    dispatch(openSettingsPage())
  }, [dispatch])

  function remove(t: VideoTemplate) {
    if (confirm(`刪除模板「${t.name}」？`)) dispatch(deleteTemplate(t.id))
  }

  return (
    <>
      <PageHead>
        <h1>品牌與模板</h1>
      </PageHead>

      <div className="grid gap-4 min-[901px]:grid-cols-2">
        <Panel>
          <h2>品牌規範</h2>
          <p className="text-xs text-muted">每次生成都會帶入，相當於 AI 的品牌手冊。</p>
          <Field label="品牌名稱">
            <input value={brand.brand_name} onChange={(e) => setBrand({ brand_name: e.target.value })} />
          </Field>
          <Field label="Slogan">
            <input value={brand.slogan} onChange={(e) => setBrand({ slogan: e.target.value })} />
          </Field>
          <Field label="語氣">
            <textarea value={brand.tone} onChange={(e) => setBrand({ tone: e.target.value })} rows={3} />
          </Field>
          <Field label="視覺風格">
            <textarea
              value={brand.visual_style}
              onChange={(e) => setBrand({ visual_style: e.target.value })}
              rows={2}
            />
          </Field>
          <Field label="品牌禁用詞（一行一個，會自動檢查）">
            <ListInput value={brand.banned_words} onChange={(banned_words) => setBrand({ banned_words })} rows={4} />
          </Field>
          <Field label="其他備註">
            <textarea value={brand.notes} onChange={(e) => setBrand({ notes: e.target.value })} rows={2} />
          </Field>
          <Button variant="primary" onClick={() => dispatch(saveBrand())}>
            儲存品牌規範
          </Button>
        </Panel>

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="mb-0">影片模板</h2>
            <Button onClick={() => dispatch(newTemplate())}>＋ 新模板</Button>
          </div>
          {templates.map((t) => (
            <div key={t.id} className="border-b border-line py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{t.name}</strong>
                <div className="flex flex-wrap items-center gap-2">
                  <LinkButton onClick={() => dispatch(editTemplate(t))}>編輯</LinkButton>
                  <LinkButton onClick={() => remove(t)}>刪除</LinkButton>
                </div>
              </div>
              <div className="text-xs text-muted">
                {t.total_seconds} 秒 · {t.aspect_ratio} · {t.beats.map((b) => b.name).join(' → ')}
              </div>
            </div>
          ))}

          {draft && (
            <div className="mt-4 border-t-2 border-accent-soft pt-3">
              <h3>{draft.id ? '編輯模板' : '新模板'}</h3>
              <div className="grid grid-cols-[2fr_1fr_1fr] gap-2">
                <Field label="名稱">
                  <input value={draft.name} onChange={(e) => setDraft({ name: e.target.value })} />
                </Field>
                <Field label="總秒數">
                  <NumberInput
                    value={draft.total_seconds}
                    onChange={(total_seconds) => setDraft({ total_seconds })}
                    min="1"
                  />
                </Field>
                <Field label="比例">
                  <select value={draft.aspect_ratio} onChange={(e) => setDraft({ aspect_ratio: e.target.value })}>
                    <option>9:16</option>
                    <option>1:1</option>
                    <option>16:9</option>
                    <option>4:5</option>
                  </select>
                </Field>
              </div>
              <span className="text-xs text-muted">
                段落（秒數加總 {draft.beats.reduce((a, b) => a + (b.seconds ?? 0), 0)} / {draft.total_seconds}）
              </span>
              {draft.beats.map((b, i) => (
                <div key={i} className="my-1.5 flex items-center gap-1.5">
                  <input
                    value={b.name}
                    onChange={(e) => setBeat(i, { name: e.target.value })}
                    placeholder="段落名"
                    className="w-[100px]"
                  />
                  <NumberInput
                    value={b.seconds}
                    onChange={(seconds) => setBeat(i, { seconds })}
                    min="0"
                    placeholder="秒"
                    className="w-16"
                  />
                  <input
                    value={b.guidance}
                    onChange={(e) => setBeat(i, { guidance: e.target.value })}
                    placeholder="給 AI 的指引"
                  />
                  <LinkButton onClick={() => dispatch(removeBeat(i))}>✕</LinkButton>
                </div>
              ))}
              <LinkButton onClick={() => dispatch(addBeat())}>＋ 段落</LinkButton>
              <Field label="備註" margin="mt-2 mb-3">
                <textarea value={draft.notes} onChange={(e) => setDraft({ notes: e.target.value })} rows={2} />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={() => dispatch(closeTemplateDraft())}>取消</Button>
                <Button variant="primary" disabled={!draft.name} onClick={() => dispatch(saveTemplate())}>
                  儲存模板
                </Button>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </>
  )
}
