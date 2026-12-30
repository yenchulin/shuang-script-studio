import type { SagaIterator } from 'redux-saga'
import { put } from 'redux-saga/effects'
import { showToast } from '@/store/uiSlice'
import { errMsg } from '@/utils'

export const toastOk = (message: string) => put(showToast({ message }))
export const toastError = (e: unknown) => put(showToast({ message: errMsg(e), kind: 'err' }))

/** Wraps a worker saga so a failure shows a toast instead of stopping the root saga. */
export function withErrorToast<A>(worker: (action: A) => SagaIterator) {
  return function* (action: A): SagaIterator {
    try {
      yield* worker(action)
    } catch (e) {
      yield toastError(e)
    }
  }
}
