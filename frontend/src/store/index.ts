import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { useDispatch, useSelector } from 'react-redux'
import createSagaMiddleware from 'redux-saga'
import rootSaga from '@/sagas'
import type { AppDispatch, RootState } from '@/types'
import config from './configSlice'
import models from './modelsSlice'
import products, { importProducts, uploadAsset } from './productsSlice'
import scriptReview from './scriptReviewSlice'
import scripts from './scriptsSlice'
import settings from './settingsSlice'
import ui from './uiSlice'

const rootReducer = combineReducers({ ui, config, products, scripts, scriptReview, models, settings })
const sagaMiddleware = createSagaMiddleware()

export const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefault) =>
    getDefault({
      thunk: false,
      // These carry a File to their saga; it never reaches the state.
      serializableCheck: { ignoredActions: [importProducts.type, uploadAsset.type] },
    }).concat(sagaMiddleware),
})

sagaMiddleware.run(rootSaga)

export const useAppDispatch = useDispatch.withTypes<AppDispatch>()
export const useAppSelector = useSelector.withTypes<RootState>()
