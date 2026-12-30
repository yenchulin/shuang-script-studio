import type { SagaIterator } from 'redux-saga'
import { call, put, select, takeLeading } from 'redux-saga/effects'
import type { AppConfig } from '@/interface'
import { api } from '@/service/api'
import { configLoaded, fetchConfig } from '@/store/configSlice'
import type { RootState } from '@/types'

export function* reloadConfig(): SagaIterator {
  const config: AppConfig = yield call(api.config.get)
  yield put(configLoaded(config))
}

function* loadOnce(): SagaIterator {
  const loaded: AppConfig | null = yield select((s: RootState) => s.config.data)
  if (loaded) return
  try {
    yield* reloadConfig()
  } catch {
    /* pages fall back to defaults and ask again when opened */
  }
}

export default function* configSaga(): SagaIterator {
  yield takeLeading(fetchConfig, loadOnce)
}
