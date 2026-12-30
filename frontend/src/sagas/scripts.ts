import type { SagaIterator } from 'redux-saga'
import { all, call, put, takeEvery, takeLatest } from 'redux-saga/effects'
import type { GenerateResult, Product, Script, ScriptSummary } from '@/interface'
import { api } from '@/service/api'
import { productsLoaded } from '@/store/productsSlice'
import {
  MAX_COMPARE,
  comparedLoaded,
  compareSuggested,
  fetchCompared,
  fetchQueue,
  generateScripts,
  generateSettled,
  openProductScripts,
  productScriptsLoaded,
  queueLoaded,
} from '@/store/scriptsSlice'
import { showToast } from '@/store/uiSlice'
import { toastOk, withErrorToast } from './helpers'

function* loadQueue({ payload: status }: ReturnType<typeof fetchQueue>): SagaIterator {
  const [scripts, products]: [ScriptSummary[], Product[]] = yield all([
    call(api.scripts.list, status || undefined),
    call(api.products.list), // for the product names
  ])
  yield put(productsLoaded(products))
  yield put(queueLoaded(scripts))
}

function* loadProductScripts(productId: number): SagaIterator {
  const scripts: ScriptSummary[] = yield call(api.scripts.listByProduct, productId)
  yield put(productScriptsLoaded({ productId, scripts }))
}

/** Several models → the same hook across models; one model → its first versions. */
function suggestComparison(created: ScriptSummary[]): number[] {
  const severalModels = new Set(created.map((s) => s.model_profile_id)).size > 1
  return severalModels
    ? created
        .filter((s) => s.hook_variant === created[0].hook_variant)
        .map((s) => s.id)
        .slice(0, MAX_COMPARE)
    : created.map((s) => s.id).slice(0, 3)
}

function* generate({ payload }: ReturnType<typeof generateScripts>): SagaIterator {
  const { productId, template_id, count, hooks, instruction, models } = payload
  try {
    const { scripts, errors }: GenerateResult = yield call(api.scripts.generate, productId, {
      template_id,
      count,
      hook_variants: hooks.length ? hooks : undefined,
      instruction: instruction.trim(),
      model_profile_ids: models.length ? models : undefined,
    })
    if (errors.length) {
      const failed = errors.map((e) => `${e.profile}（${e.message}）`).join('、')
      yield put(showToast({ message: `已產生 ${scripts.length} 個版本；失敗：${failed}`, kind: 'err' }))
    } else {
      yield toastOk(`已產生 ${scripts.length} 個版本`)
    }
    yield* loadProductScripts(productId)
    yield put(compareSuggested({ productId, ids: suggestComparison(scripts) }))
  } finally {
    yield put(generateSettled(productId))
  }
}

function* loadCompared({ payload: ids }: ReturnType<typeof fetchCompared>): SagaIterator {
  const scripts: Script[] = yield all(ids.map((id) => call(api.scripts.get, id)))
  yield put(comparedLoaded(scripts))
}

export default function* scriptsSaga(): SagaIterator {
  yield takeLatest(fetchQueue, withErrorToast(loadQueue))
  yield takeLatest(
    openProductScripts,
    withErrorToast((a: ReturnType<typeof openProductScripts>) => loadProductScripts(a.payload)),
  )
  yield takeEvery(generateScripts, withErrorToast(generate))
  yield takeLatest(fetchCompared, withErrorToast(loadCompared))
}
