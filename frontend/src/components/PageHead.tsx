import type { ReactNode } from 'react'

export default function PageHead({ children }: { children: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-end justify-between gap-4">{children}</div>
}
