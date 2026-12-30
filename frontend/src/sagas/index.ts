import type { SagaIterator } from 'redux-saga'
import { all, fork } from 'redux-saga/effects'
import configSaga from './config'
import modelsSaga from './models'
import productsSaga from './products'
import scriptReviewSaga from './scriptReview'
import scriptsSaga from './scripts'
import settingsSaga from './settings'
import uiSaga from './ui'

export default function* rootSaga(): SagaIterator {
  yield all(
    [uiSaga, configSaga, productsSaga, scriptsSaga, scriptReviewSaga, modelsSaga, settingsSaga].map((saga) =>
      fork(saga),
    ),
  )
}
