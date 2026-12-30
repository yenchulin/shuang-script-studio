// Edits a string[] as one item per line.
import type { ListInputProps } from '@/interface'
import { LazyTextarea } from './LazyField'

export default function ListInput({ value, onChange, placeholder = '一行一項', rows = 3 }: ListInputProps) {
  return (
    <LazyTextarea
      value={value.join('\n')}
      onCommit={(text) =>
        onChange(
          text
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        )
      }
      rows={rows}
      placeholder={placeholder}
    />
  )
}
