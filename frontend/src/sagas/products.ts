import type { SagaIterator } from 'redux-saga'
import { call, put, takeEvery, takeLatest } from 'redux-saga/effects'
import type { Product } from '@/interface'
import { navigateTo } from '@/navigation'
import { api } from '@/service/api'
import {
  assetAttached,
  deleteProduct,
  fetchProduct,
  fetchProducts,
  importProducts,
  openAsset,
  productLoaded,
  productsLoaded,
  productsSettled,
  saveProduct,
  saveProductSettled,
  uploadAsset,
  uploadSettled,
} from '@/store/productsSlice'
import { showToast } from '@/store/uiSlice'
import { toastOk, withErrorToast } from './helpers'

function* loadAll(): SagaIterator {
  try {
    const products: Product[] = yield call(api.products.list)
    yield put(productsLoaded(products))
  } finally {
    yield put(productsSettled())
  }
}

function* importCsv({ payload: file }: ReturnType<typeof importProducts>): SagaIterator {
  const r: Awaited<ReturnType<typeof api.products.importCsv>> = yield call(api.products.importCsv, file)
  const failed = r.errors.length
  if (failed) console.warn(r.errors)
  yield put(
    showToast({
      message: `新增 ${r.created}、更新 ${r.updated}${failed ? `，${failed} 行有錯` : ''}`,
      kind: failed ? 'err' : 'ok',
    }),
  )
  yield put(fetchProducts())
}

function* loadOne({ payload: id }: ReturnType<typeof fetchProduct>): SagaIterator {
  const product: Product = yield call(api.products.get, id)
  yield put(productLoaded(product))
}

function* save({ payload: { id, body } }: ReturnType<typeof saveProduct>): SagaIterator {
  try {
    const p: Product = id ? yield call(api.products.update, id, body) : yield call(api.products.create, body)
    yield toastOk('已儲存')
    yield call(navigateTo, `/products/${p.id}`)
  } finally {
    yield put(saveProductSettled())
  }
}

function* remove({ payload: id }: ReturnType<typeof deleteProduct>): SagaIterator {
  yield call(api.products.remove, id)
  yield call(navigateTo, '/products')
}

async function putFile(url: string, file: File) {
  const res = await fetch(url, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
  })
  if (!res.ok) throw new Error(`S3 上傳失敗（${res.status}），請檢查 bucket CORS 設定`)
}

function* upload({ payload: { productId, file } }: ReturnType<typeof uploadAsset>): SagaIterator {
  try {
    const { key, upload_url }: { key: string; upload_url: string } = yield call(
      api.products.presignAsset,
      productId,
      file,
    )
    yield call(putFile, upload_url, file)
    const product: Product = yield call(api.products.attachAsset, productId, key)
    yield put(assetAttached(product))
    yield toastOk('已上傳')
  } finally {
    yield put(uploadSettled())
  }
}

function* previewAsset({ payload: { productId, key } }: ReturnType<typeof openAsset>): SagaIterator {
  const { url }: { url: string | null } = yield call(api.products.assetUrl, productId, key)
  if (url) window.open(url, '_blank')
  else yield put(showToast({ message: '未設定 S3，無法預覽', kind: 'err' }))
}

export default function* productsSaga(): SagaIterator {
  yield takeLatest(fetchProducts, withErrorToast(loadAll))
  yield takeEvery(importProducts, withErrorToast(importCsv))
  yield takeLatest(fetchProduct, withErrorToast(loadOne))
  yield takeEvery(saveProduct, withErrorToast(save))
  yield takeEvery(deleteProduct, withErrorToast(remove))
  yield takeEvery(uploadAsset, withErrorToast(upload))
  yield takeEvery(openAsset, withErrorToast(previewAsset))
}
