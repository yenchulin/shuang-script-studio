import type { ReactNode } from 'react'
import { cx } from '@/utils'

/** Dialog over the page. Clicking outside calls onDismiss, if given. */
export function Modal({ wide, onDismiss, children }: { wide?: boolean; onDismiss?: () => void; children: ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[rgba(40,35,30,.35)]"
      onClick={(e) => e.target === e.currentTarget && onDismiss?.()}
    >
      <div
        role="dialog"
        className={cx(
          'max-h-[92vh] overflow-auto rounded-[10px] bg-panel p-5',
          wide ? 'w-[min(760px,94vw)]' : 'w-[min(480px,92vw)]',
        )}
      >
        {children}
      </div>
    </div>
  )
}

export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="mt-4 flex justify-end gap-2">{children}</div>
}
