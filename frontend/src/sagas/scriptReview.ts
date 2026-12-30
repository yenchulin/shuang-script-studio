import { eventChannel, type EventChannel, type SagaIterator } from 'redux-saga'
import { all, call, fork, put, race, select, take, takeEvery, takeLatest } from 'redux-saga/effects'
import type { Product, Script, ScriptReviewState, ScriptSummary } from '@/interface'
import { navigateTo } from '@/navigation'
import { api } from '@/service/api'
import { asConflict } from '@/service/api/error'
import {
  actionSettled,
  actionStarted,
  approveScript,
  closeScript,
  commentScript,
  conflictFound,
  contextLoaded,
  discardEdits,
  downloadScript,
  duplicateScript,
  markExported,
  newerFound,
  openScript,
  regenerateScript,
  rejectScript,
  saveScript,
  scriptLoaded,
  setComment,
} from '@/store/scriptReviewSlice'
import type { RootState } from '@/types'
import { toastError, toastOk, withErrorToast } from './helpers'

const POLL_MS = 20_000

const selectReview = (s: RootState) => s.scriptReview

// ---- while a script is open: load it, then watch for changes by others ----

function* load(id: number): SagaIterator {
  const script: Script = yield call(api.scripts.get, id)
  yield put(scriptLoaded(script))
  const [product, lineage]: [Product, ScriptSummary[]] = yield all([
    call(api.products.get, script.product_id),
    call(api.scripts.lineage, id),
  ])
  yield put(contextLoaded({ assets: product.assets, lineage }))
}

/** Ticks every 20s, and when the user returns to the tab. */
function updateTicks(): EventChannel<true> {
  return eventChannel((emit) => {
    const tick = () => emit(true)
    const timer = window.setInterval(tick, POLL_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  })
}

function* checkForUpdates(id: number): SagaIterator {
  const before: ScriptReviewState = yield select(selectReview)
  if (!before.script || before.busy || before.conflict || document.visibilityState !== 'visible') return
  try {
    const latest: Script = yield call(api.scripts.get, id)
    const now: ScriptReviewState = yield select(selectReview)
    if (latest.version === now.script?.version) return
    if (now.dirty) {
      yield put(newerFound(latest))
    } else {
      yield put(scriptLoaded(latest))
      yield toastOk(`${latest.last_editor || '其他人'} 更新了這支腳本，已載入最新版`)
    }
  } catch {
    /* ignore polling errors */
  }
}

function* watchForUpdates(id: number): SagaIterator {
  const ticks: EventChannel<true> = yield call(updateTicks)
  try {
    while (true) {
      yield take(ticks)
      yield* checkForUpdates(id)
    }
  } finally {
    ticks.close()
  }
}

function* session(id: number): SagaIterator {
  yield fork(watchForUpdates, id)
  try {
    yield* load(id)
  } catch (e) {
    yield toastError(e)
  }
}

function* runSession({ payload: id }: ReturnType<typeof openScript>): SagaIterator {
  yield race([call(session, id), take(closeScript)])
}

// ---- actions on the open script ----

/** Runs a request that returns the updated script; shows the conflict dialog if someone else saved first. */
function* act(id: number, request: () => Promise<Script>, message: string, withMine = false): SagaIterator {
  yield put(actionStarted(id))
  try {
    const script: Script = yield call(request)
    yield put(scriptLoaded(script))
    yield toastOk(message)
  } catch (e) {
    const c = asConflict(e)
    if (c) yield put(conflictFound({ message: c.message, current: c.current, withMine }))
    else yield toastError(e)
  } finally {
    yield put(actionSettled(id))
  }
}

function* save({ payload }: ReturnType<typeof saveScript>): SagaIterator {
  const { script, title, shots }: ScriptReviewState = yield select(selectReview)
  if (!script) return
  const version = payload.baseVersion ?? script.version
  yield* act(script.id, () => api.scripts.update(script.id, { version, title, shots }), '已儲存並重新檢查', true)
}

function* approve(): SagaIterator {
  const { script }: ScriptReviewState = yield select(selectReview)
  if (!script) return
  yield* act(script.id, () => api.scripts.review(script.id, { action: 'approve', version: script.version }), '已核准')
}

function* reject({ payload: { tags, note } }: ReturnType<typeof rejectScript>): SagaIterator {
  const { script }: ScriptReviewState = yield select(selectReview)
  if (!script) return
  yield* act(
    script.id,
    () => api.scripts.review(script.id, { action: 'reject', reason_tags: tags, note, version: script.version }),
    '已退回',
  )
}

function* comment(): SagaIterator {
  const { script, comment }: ScriptReviewState = yield select(selectReview)
  const note = comment.trim()
  if (!script || !note) return
  yield* act(script.id, () => api.scripts.review(script.id, { action: 'comment', note }), '已留言')
  yield put(setComment(''))
}

function* exported(): SagaIterator {
  const { script }: ScriptReviewState = yield select(selectReview)
  if (script) yield* act(script.id, () => api.scripts.markExported(script.id), '已標記匯出')
}

function* regenerate({ payload }: ReturnType<typeof regenerateScript>): SagaIterator {
  const { script }: ScriptReviewState = yield select(selectReview)
  if (!script) return
  yield put(actionStarted(script.id))
  try {
    const created: Script = yield call(api.scripts.regenerate, script.id, {
      instruction: payload.instruction,
      shot_idx: payload.shotIdx,
      model_profile_id: payload.modelId,
    })
    yield toastOk('已產生新版本')
    // Rewriting takes a while; don't pull the user back if they've moved on.
    const { id }: ScriptReviewState = yield select(selectReview)
    if (id === script.id) {
      yield put(discardEdits()) // already confirmed, so the leave guard shouldn't ask again
      yield call(navigateTo, `/scripts/${created.id}`)
    }
  } finally {
    yield put(actionSettled(script.id))
  }
}

function* duplicate(): SagaIterator {
  const { script }: ScriptReviewState = yield select(selectReview)
  if (!script) return
  const copy: Script = yield call(api.scripts.duplicate, script.id)
  yield call(navigateTo, `/scripts/${copy.id}`)
}

function* download({ payload: kind }: ReturnType<typeof downloadScript>): SagaIterator {
  const { script }: ScriptReviewState = yield select(selectReview)
  if (script) yield call(kind === 'csv' ? api.scripts.downloadCsv : api.scripts.downloadPrompts, script.id)
}

export default function* scriptReviewSaga(): SagaIterator {
  yield takeLatest(openScript, runSession)
  yield takeEvery(saveScript, save)
  yield takeEvery(approveScript, approve)
  yield takeEvery(rejectScript, reject)
  yield takeEvery(commentScript, comment)
  yield takeEvery(markExported, exported)
  yield takeEvery(regenerateScript, withErrorToast(regenerate))
  yield takeEvery(duplicateScript, withErrorToast(duplicate))
  yield takeEvery(downloadScript, withErrorToast(download))
}
