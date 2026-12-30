// Text fields that report their value only once the user is done editing (blur, Enter, spinner click).
// React's onChange fires on every keystroke, so these listen to the browser's native "change" event.
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import type { LazyFieldProps } from '@/interface'

function useLazyField<T extends HTMLInputElement | HTMLTextAreaElement>({ value, onCommit }: LazyFieldProps) {
  const ref = useRef<T>(null)
  const latestCommit = useRef(onCommit)
  const [commits, setCommits] = useState(0)

  useLayoutEffect(() => {
    latestCommit.current = onCommit
  })

  useEffect(() => {
    const el = ref.current!
    const onNativeChange = () => {
      latestCommit.current(el.value)
      setCommits((n) => n + 1)
    }
    el.addEventListener('change', onNativeChange)
    return () => el.removeEventListener('change', onNativeChange)
  }, [])

  // Show the parent's value when it changes, and after a commit (the parent may have normalized the text).
  useLayoutEffect(() => {
    const el = ref.current!
    if (el.value !== value) el.value = value
  }, [value, commits])

  return ref
}

export function LazyInput({
  value,
  onCommit,
  ...rest
}: LazyFieldProps & Omit<ComponentProps<'input'>, 'value' | 'ref'>) {
  const ref = useLazyField<HTMLInputElement>({ value, onCommit })
  return <input {...rest} ref={ref} />
}

export function LazyTextarea({
  value,
  onCommit,
  ...rest
}: LazyFieldProps & Omit<ComponentProps<'textarea'>, 'value' | 'ref'>) {
  const ref = useLazyField<HTMLTextAreaElement>({ value, onCommit })
  return <textarea {...rest} ref={ref} />
}
