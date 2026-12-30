import type { SagaIterator } from 'redux-saga'
import { all, call, put, select, takeEvery, takeLatest } from 'redux-saga/effects'
import type { BrandGuide, VideoTemplate } from '@/interface'
import { api } from '@/service/api'
import {
  brandLoaded,
  closeTemplateDraft,
  deleteTemplate,
  fetchTemplates,
  openSettingsPage,
  saveBrand,
  saveTemplate,
  templatesLoaded,
} from '@/store/settingsSlice'
import type { RootState, TemplateDraft } from '@/types'
import { toastOk, withErrorToast } from './helpers'

function* loadTemplates(): SagaIterator {
  const templates: VideoTemplate[] = yield call(api.settings.templates)
  yield put(templatesLoaded(templates))
}

function* loadPage(): SagaIterator {
  const [brand, templates]: [BrandGuide, VideoTemplate[]] = yield all([
    call(api.settings.brand),
    call(api.settings.templates),
  ])
  yield put(brandLoaded(brand))
  yield put(templatesLoaded(templates))
}

function* storeBrand(): SagaIterator {
  const draft: BrandGuide = yield select((s: RootState) => s.settings.brand)
  const saved: BrandGuide = yield call(api.settings.saveBrand, draft)
  yield put(brandLoaded(saved))
  yield toastOk('品牌規範已儲存')
}

function* storeTemplate(): SagaIterator {
  const draft: TemplateDraft | null = yield select((s: RootState) => s.settings.draft)
  if (!draft) return
  const { id, ...rest } = draft
  const body = {
    ...rest,
    total_seconds: rest.total_seconds as number, // if left empty, the API's validation message is shown
    beats: rest.beats.filter((b) => b.name.trim()).map((b) => ({ ...b, seconds: b.seconds || null })),
  }
  if (id) yield call(api.settings.updateTemplate, id, body)
  else yield call(api.settings.createTemplate, body)
  yield* loadTemplates()
  yield put(closeTemplateDraft())
  yield toastOk('模板已儲存')
}

function* removeTemplate({ payload: id }: ReturnType<typeof deleteTemplate>): SagaIterator {
  yield call(api.settings.deleteTemplate, id)
  yield* loadTemplates()
}

export default function* settingsSaga(): SagaIterator {
  yield takeLatest(openSettingsPage, withErrorToast(loadPage))
  yield takeLatest(fetchTemplates, withErrorToast(loadTemplates))
  yield takeEvery(saveBrand, withErrorToast(storeBrand))
  yield takeEvery(saveTemplate, withErrorToast(storeTemplate))
  yield takeEvery(deleteTemplate, withErrorToast(removeTemplate))
}
