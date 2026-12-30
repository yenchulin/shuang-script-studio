// Shown when someone else saved the script after you opened it.
import type { ConflictDialogProps, ConflictDiff, MyEdits, Script, Shot } from '@/interface'
import { SOURCE_LABEL } from '@/types'
import { Button } from './Button'
import { Modal, ModalActions } from './Modal'

const FIELDS: [keyof Shot, string][] = [
  ['seconds', '秒數'],
  ['source', '來源'],
  ['visual', '畫面'],
  ['camera', '鏡頭'],
  ['on_screen_text', '字卡'],
  ['voiceover', '配音'],
]

function show(shot: Shot | undefined, key: keyof Shot): string {
  if (!shot) return '（無此鏡頭）'
  const v = shot[key]
  if (key === 'source') return SOURCE_LABEL[v as Shot['source']]
  return Array.isArray(v) ? v.join('、') : String(v ?? '')
}

function diff(current: Script, mine: MyEdits | null): ConflictDiff[] {
  if (!mine) return []
  const out: ConflictDiff[] = []
  if (mine.title !== current.title) {
    out.push({ idx: 0, field: '標題', theirs: current.title, mine: mine.title })
  }
  const n = Math.max(mine.shots.length, current.shots.length)
  for (let i = 1; i <= n; i++) {
    const a = current.shots.find((s) => s.idx === i)
    const b = mine.shots.find((s) => s.idx === i)
    for (const [key, label] of FIELDS) {
      const t = show(a, key)
      const m = show(b, key)
      if (t !== m) out.push({ idx: i, field: label, theirs: t, mine: m })
    }
  }
  return out
}

export default function ConflictDialog({
  message,
  current,
  mine,
  onLoadLatest,
  onOverwrite,
  onCancel,
}: ConflictDialogProps) {
  const diffs = diff(current, mine)

  return (
    <Modal wide>
      <h2>⚠️ 這支腳本剛被改過</h2>
      <p>{message}，你的操作沒有送出。</p>

      {mine ? (
        <>
          <p className="text-xs text-muted">你和對方內容不同的地方：</p>
          {diffs.length > 0 ? (
            <div className="max-h-[50vh] overflow-auto rounded-lg border border-line [&_td]:text-[13px]">
              <table>
                <thead>
                  <tr>
                    <th>位置</th>
                    <th>對方的版本</th>
                    <th>你的修改</th>
                  </tr>
                </thead>
                <tbody>
                  {diffs.map((d, n) => (
                    <tr key={n}>
                      <td className="whitespace-nowrap">
                        {d.idx ? `#${d.idx} ` : ''}
                        {d.field}
                      </td>
                      <td>{d.theirs || '—'}</td>
                      <td className="bg-warn-soft">{d.mine || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-muted">內容相同（對方可能只改了狀態）。</p>
          )}
        </>
      ) : (
        <p className="text-xs text-muted">請先看過最新內容再核准或退回。</p>
      )}

      <ModalActions>
        <Button onClick={onCancel}>先不處理</Button>
        {diffs.length > 0 && (
          <Button variant="danger" onClick={onOverwrite}>
            用我的版本覆蓋
          </Button>
        )}
        <Button variant="primary" onClick={onLoadLatest}>
          {diffs.length > 0 ? '載入最新版（放棄我的修改）' : '載入最新版'}
        </Button>
      </ModalActions>
    </Modal>
  )
}
