import type { SagaIterator } from 'redux-saga'
import { delay, put, takeLatest } from 'redux-saga/effects'
import { hideToast, showToast } from '@/store/uiSlice'

function* autoHide({ payload }: ReturnType<typeof showToast>): SagaIterator {
  yield delay(payload.kind === 'err' ? 6000 : 2500)
  yield put(hideToast())
}

export default function* uiSaga(): SagaIterator {
  yield takeLatest(showToast, autoHide)
}
