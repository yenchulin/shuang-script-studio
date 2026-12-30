import type { SagaIterator } from 'redux-saga'
import { all, call, put, select, takeEvery, takeLatest } from 'redux-saga/effects'
import type {
  ModelProfile,
  ModelProfileInput,
  ModelStats,
  ModelTestResult,
  ProviderInfo,
  VideoTemplate,
} from '@/interface'
import { api } from '@/service/api'
import {
  closeModelDraft,
  deleteModel,
  fetchProfiles,
  filterStats,
  openModelsPage,
  profilesLoaded,
  providersLoaded,
  saveModel,
  saveModelSettled,
  setDefaultModel,
  statsLoaded,
  testFinished,
  testModel,
  toModelInput,
  toggleModelEnabled,
} from '@/store/modelsSlice'
import { templatesLoaded } from '@/store/settingsSlice'
import type { ModelDraft, RootState } from '@/types'
import { errMsg } from '@/utils'
import { reloadConfig } from './config'
import { toastOk, withErrorToast } from './helpers'

function* loadProfiles(): SagaIterator {
  const profiles: ModelProfile[] = yield call(api.models.list)
  yield put(profilesLoaded(profiles))
}

function* loadStats(): SagaIterator {
  const templateId: number | null = yield select((s: RootState) => s.models.statsTemplateId)
  const stats: ModelStats[] = yield call(api.models.stats, templateId ?? undefined)
  yield put(statsLoaded(stats))
}

function* loadPage(): SagaIterator {
  const [profiles, providers, templates]: [ModelProfile[], ProviderInfo[], VideoTemplate[]] = yield all([
    call(api.models.list),
    call(api.models.providers),
    call(api.settings.templates),
  ])
  yield put(profilesLoaded(profiles))
  yield put(providersLoaded(providers))
  yield put(templatesLoaded(templates))
  yield* loadStats()
}

function* reload(): SagaIterator {
  yield* loadProfiles()
  yield* loadStats()
}

function* save(): SagaIterator {
  try {
    const draft: ModelDraft | null = yield select((s: RootState) => s.models.draft)
    if (!draft) return
    const { id, ...rest } = draft
    const body: ModelProfileInput = {
      ...rest,
      name: rest.name.trim(),
      model: rest.model.trim(),
      base_url: rest.base_url.trim(),
      api_key_env: rest.api_key_env.trim().toUpperCase(),
      max_tokens: rest.max_tokens as number, // if left empty, the API's validation message is shown
    }
    const p: ModelProfile = id ? yield call(api.models.update, id, body) : yield call(api.models.create, body)
    yield put(closeModelDraft())
    yield* reload()
    yield* reloadConfig()
    yield toastOk(
      p.key_configured
        ? '已儲存，建議按「測試」確認可以用'
        : `已儲存。伺服器還沒有 ${p.api_key_env}，請加到伺服器的 .env 後執行 docker compose up -d`,
    )
  } finally {
    yield put(saveModelSettled())
  }
}

function* setDefault({ payload: p }: ReturnType<typeof setDefaultModel>): SagaIterator {
  yield call(api.models.setDefault, p.id)
  yield* reload()
  yield* reloadConfig()
  yield toastOk(`預設模型改為「${p.name}」`)
}

function* toggleEnabled({ payload: p }: ReturnType<typeof toggleModelEnabled>): SagaIterator {
  yield call(api.models.update, p.id, { ...toModelInput(p), enabled: !p.enabled })
  yield* reload()
}

function* remove({ payload: id }: ReturnType<typeof deleteModel>): SagaIterator {
  yield call(api.models.remove, id)
  yield* reload()
}

function* test({ payload: id }: ReturnType<typeof testModel>): SagaIterator {
  let result: ModelTestResult
  try {
    result = yield call(api.models.test, id)
  } catch (e) {
    result = { ok: false, message: errMsg(e), latency_ms: null, input_tokens: null, output_tokens: null, sample: null }
  }
  yield put(testFinished({ id, result }))
}

export default function* modelsSaga(): SagaIterator {
  yield takeLatest(openModelsPage, withErrorToast(loadPage))
  yield takeLatest(fetchProfiles, withErrorToast(loadProfiles))
  yield takeLatest(filterStats, withErrorToast(loadStats))
  yield takeEvery(saveModel, withErrorToast(save))
  yield takeEvery(setDefaultModel, withErrorToast(setDefault))
  yield takeEvery(toggleModelEnabled, withErrorToast(toggleEnabled))
  yield takeEvery(deleteModel, withErrorToast(remove))
  yield takeEvery(testModel, test)
}
