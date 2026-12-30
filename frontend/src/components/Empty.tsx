import type { ReactNode } from 'react'

export default function Empty({ children }: { children: ReactNode }) {
  return <div className="p-10 text-center text-muted">{children}</div>
}
