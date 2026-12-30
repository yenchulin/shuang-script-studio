import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { Product, ProductsState } from '@/interface'
import type { ProductInput } from '@/types'

const initialState: ProductsState = { items: [], loading: false, current: null, saving: false, uploading: false }

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {
    fetchProducts(state) {
      state.loading = true
    },
    productsLoaded(state, action: PayloadAction<Product[]>) {
      state.items = action.payload
    },
    productsSettled(state) {
      state.loading = false
    },
    importProducts(_state, _action: PayloadAction<File>) {},

    fetchProduct(state, _action: PayloadAction<number>) {
      state.current = null
    },
    productLoaded(state, action: PayloadAction<Product>) {
      state.current = action.payload
    },
    saveProduct(state, _action: PayloadAction<{ id?: number; body: ProductInput }>) {
      state.saving = true
    },
    saveProductSettled(state) {
      state.saving = false
    },
    deleteProduct(_state, _action: PayloadAction<number>) {},

    uploadAsset(state, _action: PayloadAction<{ productId: number; file: File }>) {
      state.uploading = true
    },
    assetAttached(state, action: PayloadAction<Product>) {
      // The user may have opened another product while the file was uploading.
      if (state.current?.id === action.payload.id) state.current = action.payload
    },
    uploadSettled(state) {
      state.uploading = false
    },
    openAsset(_state, _action: PayloadAction<{ productId: number; key: string }>) {},
  },
})

export const {
  fetchProducts,
  productsLoaded,
  productsSettled,
  importProducts,
  fetchProduct,
  productLoaded,
  saveProduct,
  saveProductSettled,
  deleteProduct,
  uploadAsset,
  assetAttached,
  uploadSettled,
  openAsset,
} = productsSlice.actions
export default productsSlice.reducer
