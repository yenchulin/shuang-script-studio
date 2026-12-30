import type { ShotCardProps } from '@/interface'
import { SOURCE_LABEL, type ShotSource } from '@/types'
import { spokenLength, cx } from '@/utils'
import { LinkButton } from './Button'
import Field from './Field'
import { LazyInput, LazyTextarea } from './LazyField'
import Notice from './Notice'
import Pill from './Pill'
import TagToggle from './TagToggle'

const SOURCE_BORDER: Record<ShotSource, string> = {
  ai_generate: 'border-l-info',
  real_footage: 'border-l-warn',
  template: 'border-l-muted',
}
const SOURCES = Object.keys(SOURCE_LABEL) as ShotSource[]

/** Field label with a "used/limit" counter that turns red over the limit. */
function CounterLabel({
  text,
  count,
  limit,
  unit = '',
}: {
  text: string
  count: number
  limit: number
  unit?: string
}) {
  return (
    <>
      {text}{' '}
      <em className={cx('ml-1.5 not-italic', count > limit ? 'font-semibold text-err' : 'text-muted')}>
        {count}/{limit}
        {unit}
      </em>
    </>
  )
}

export default function ShotCard({
  shot,
  issues,
  readonly,
  charsPerSecond,
  textMax,
  assets,
  busy,
  onChange,
  onRegenerate,
  onRemove,
  onMoveUp,
}: ShotCardProps) {
  const voLimit = Math.floor(shot.seconds * charsPerSecond)
  const voLen = spokenLength(shot.voiceover)
  const textLen = spokenLength(shot.on_screen_text)

  function toggleAsset(a: string) {
    const refs = shot.asset_refs
    onChange({ asset_refs: refs.includes(a) ? refs.filter((x) => x !== a) : [...refs, a] })
  }

  return (
    <div className={cx('mb-3 rounded-[10px] border border-l-4 border-line bg-panel p-4', SOURCE_BORDER[shot.source])}>
      <div className="mb-2.5 flex items-center gap-2">
        <strong>#{shot.idx}</strong>
        {shot.beat && <span className="text-xs text-muted">{shot.beat}</span>}
        {readonly ? (
          <>
            <Pill>{shot.seconds} 秒</Pill>
            <Pill>{SOURCE_LABEL[shot.source]}</Pill>
          </>
        ) : (
          <>
            <LazyInput
              className="w-[70px]"
              type="number"
              min="0.5"
              step="0.5"
              value={String(shot.seconds)}
              onCommit={(v) => onChange({ seconds: Number(v) || 1 })}
            />
            <span className="text-xs text-muted">秒</span>
            <select
              className="w-[110px]"
              value={shot.source}
              onChange={(e) => onChange({ source: e.target.value as ShotSource })}
            >
              {SOURCES.map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABEL[s]}
                </option>
              ))}
            </select>
          </>
        )}
        <div className="flex-1" />
        {!readonly && (
          <>
            <LinkButton className="text-xs" disabled={busy} title="請 AI 只重寫這個鏡頭" onClick={onRegenerate}>
              ↻ 重寫此鏡頭
            </LinkButton>
            <LinkButton className="text-xs" disabled={shot.idx === 1} title="上移" onClick={onMoveUp}>
              ↑
            </LinkButton>
            <LinkButton className="text-xs" title="刪除鏡頭" onClick={onRemove}>
              ✕
            </LinkButton>
          </>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-4">
        <div className="col-span-full">
          <Field margin="mb-2" label="畫面">
            {readonly ? (
              <div>{shot.visual}</div>
            ) : (
              <LazyTextarea rows={2} value={shot.visual} onCommit={(visual) => onChange({ visual })} />
            )}
          </Field>
        </div>
        <Field margin="mb-2" label="鏡頭運動">
          {readonly ? (
            <div>{shot.camera || '—'}</div>
          ) : (
            <LazyInput value={shot.camera} onCommit={(camera) => onChange({ camera })} />
          )}
        </Field>
        <Field margin="mb-2" label={<CounterLabel text="字卡" count={textLen} limit={textMax} />}>
          {readonly ? (
            <div>{shot.on_screen_text || '—'}</div>
          ) : (
            <input value={shot.on_screen_text} onChange={(e) => onChange({ on_screen_text: e.target.value })} />
          )}
        </Field>
        <div className="col-span-full">
          <Field margin="mb-2" label={<CounterLabel text="配音" count={voLen} limit={voLimit} unit=" 字" />}>
            {readonly ? (
              <div>{shot.voiceover || '—'}</div>
            ) : (
              <textarea rows={2} value={shot.voiceover} onChange={(e) => onChange({ voiceover: e.target.value })} />
            )}
          </Field>
        </div>
        {(assets.length > 0 || shot.asset_refs.length > 0) && (
          <div className="col-span-full mb-2">
            <span className="text-xs text-muted">素材</span>
            <div className="flex flex-wrap gap-1">
              {readonly ? (
                <>
                  {shot.asset_refs.map((a) => (
                    <Pill key={a}>{a}</Pill>
                  ))}
                  {!shot.asset_refs.length && <span className="text-xs text-muted">—</span>}
                </>
              ) : (
                [...new Set([...assets, ...shot.asset_refs])].map((a) => (
                  <TagToggle key={a} on={shot.asset_refs.includes(a)} onClick={() => toggleAsset(a)}>
                    {a.split('/').pop()}
                  </TagToggle>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {issues.map((i, n) => (
        <Notice key={n} tone={i.level}>
          {i.message}
        </Notice>
      ))}
    </div>
  )
}
