import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import IssueCounts from '@/components/IssueCounts'
import PageHead from '@/components/PageHead'
import Panel from '@/components/Panel'
import StatusBadge from '@/components/StatusBadge'
import { useAppDispatch, useAppSelector } from '@/store'
import { fetchCompared } from '@/store/scriptsSlice'
import { SOURCE_LABEL, type ShotSource } from '@/types'

const SOURCE_BORDER: Record<ShotSource, string> = {
  ai_generate: 'border-info',
  real_footage: 'border-warn',
  template: 'border-line',
}

export default function CompareView() {
  const [params] = useSearchParams()
  const ids = params.get('ids') ?? ''
  const dispatch = useAppDispatch()
  const scripts = useAppSelector((s) => s.scripts.compared)

  useEffect(() => {
    dispatch(fetchCompared(ids.split(',').map(Number).filter(Boolean)))
  }, [dispatch, ids])

  return (
    <>
      <PageHead>
        <div>
          {scripts[0] && (
            <Link to={`/products/${scripts[0].product_id}`} className="text-xs">
              ← {scripts[0].product_name}
            </Link>
          )}
          <h1>並排比較</h1>
          <p className="text-muted">挑出最好的，點進去核准或修改</p>
        </div>
      </PageHead>

      <div
        className="grid gap-3 overflow-x-auto"
        style={{ gridTemplateColumns: `repeat(${scripts.length || 1}, minmax(260px, 1fr))` }}
      >
        {scripts.map((s) => (
          <Panel key={s.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link to={`/scripts/${s.id}`}>
                <strong>
                  #{s.id} {s.hook_variant}
                </strong>
              </Link>
              <StatusBadge status={s.status} />
            </div>
            <div className="mt-1.5 mb-0.5 inline-block rounded-md bg-ink px-2.5 py-0.5 text-xs text-white">
              {s.model_profile_name || s.model_id}
            </div>
            <p className="text-xs text-muted">{s.title}</p>
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
              <IssueCounts errors={s.error_count} warnings={s.warning_count} />
              {!!s.latency_ms && <span className="text-muted">{(s.latency_ms / 1000).toFixed(1)}s</span>}
              {!!s.output_tokens && <span className="text-muted">{s.output_tokens} tokens</span>}
            </div>
            {s.shots.map((sh) => (
              <div key={sh.idx} className={`mb-2 border-l-3 px-2 py-1 ${SOURCE_BORDER[sh.source]}`}>
                <div className="text-xs text-muted">
                  #{sh.idx} · {sh.seconds}s · {SOURCE_LABEL[sh.source]}
                </div>
                {sh.on_screen_text && <div className="text-[15px] font-bold">{sh.on_screen_text}</div>}
                <div className="text-xs">{sh.visual}</div>
                {sh.voiceover && <div className="text-xs text-accent">🎙 {sh.voiceover}</div>}
              </div>
            ))}
            <Link
              to={`/scripts/${s.id}`}
              className="mt-2 inline-flex items-center rounded-lg border border-line bg-panel px-3.5 py-1.5 whitespace-nowrap text-ink"
            >
              打開審核 →
            </Link>
          </Panel>
        ))}
      </div>
    </>
  )
}
