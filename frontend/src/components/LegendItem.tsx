import type { ReactNode } from 'react'

export default function LegendItem({ color, children }: { color: string; children: ReactNode }) {
  return (
    <div className="my-0.5 flex items-center gap-2">
      <i className={`inline-block size-2.5 rounded-xs ${color}`} />
      {children}
    </div>
  )
}
