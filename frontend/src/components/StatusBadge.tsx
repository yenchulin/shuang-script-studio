import { STATUS_LABEL, type PillTone, type ScriptStatus } from '@/types'
import Pill from './Pill'

export const STATUS_TONE: Record<ScriptStatus, PillTone> = {
  in_review: 'info',
  approved: 'ok',
  rejected: 'err',
  exported: 'export',
}

export default function StatusBadge({ status }: { status: ScriptStatus }) {
  return <Pill tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Pill>
}
