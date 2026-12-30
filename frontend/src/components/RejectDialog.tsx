import { useState } from 'react'
import type { RejectDialogProps } from '@/interface'
import { Button } from './Button'
import Field from './Field'
import { Modal, ModalActions } from './Modal'
import TagToggle from './TagToggle'

export default function RejectDialog({ tags, onSubmit, onCancel }: RejectDialogProps) {
  const [selected, setSelected] = useState<string[]>([])
  const [note, setNote] = useState('')

  function toggle(t: string) {
    setSelected(selected.includes(t) ? selected.filter((x) => x !== t) : [...selected, t])
  }

  return (
    <Modal onDismiss={onCancel}>
      <h2>退回原因</h2>
      <p className="text-xs text-muted">原因會回饋給 AI，下次生成時避免同樣問題。</p>
      <div className="mb-3 flex flex-wrap gap-1">
        {tags.map((t) => (
          <TagToggle key={t} on={selected.includes(t)} onClick={() => toggle(t)}>
            {t}
          </TagToggle>
        ))}
      </div>
      <Field label="補充說明（選填，但很有幫助）">
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="例如：開場太像廣告，希望更像朋友聊天"
        />
      </Field>
      <ModalActions>
        <Button onClick={onCancel}>取消</Button>
        <Button variant="dangerSolid" disabled={!selected.length} onClick={() => onSubmit(selected, note.trim())}>
          退回
        </Button>
      </ModalActions>
    </Modal>
  )
}
