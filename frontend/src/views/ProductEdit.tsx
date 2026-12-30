import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/Button'
import Field from '@/components/Field'
import ListInput from '@/components/ListInput'
import NumberInput from '@/components/NumberInput'
import PageHead from '@/components/PageHead'
import Panel from '@/components/Panel'
import { useAppDispatch, useAppSelector } from '@/store'
import { deleteProduct, fetchProduct, saveProduct } from '@/store/productsSlice'
import type { ProductInput } from '@/types'

const BLANK: ProductInput = {
  sku: '',
  name: '',
  series: '',
  price: null,
  selling_points: [],
  facts: [],
  target_scenarios: [],
  forbidden_claims: [],
  assets: [],
}

export default function ProductEdit({ id }: { id?: number }) {
  const dispatch = useAppDispatch()
  const product = useAppSelector((s) => s.products.current)

  useEffect(() => {
    if (id) dispatch(fetchProduct(id))
  }, [dispatch, id])

  if (!id) return <ProductForm initial={BLANK} />
  if (product?.id !== id) return null
  const { id: _id, status_counts: _sc, ...initial } = product
  return <ProductForm id={id} initial={initial} />
}

function ProductForm({ id, initial }: { id?: number; initial: ProductInput }) {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const saving = useAppSelector((s) => s.products.saving)
  const [form, setForm] = useState(initial)

  const update = (patch: Partial<ProductInput>) => setForm((f) => ({ ...f, ...patch }))

  function save() {
    const body = { ...form, sku: form.sku.trim(), name: form.name.trim(), series: form.series.trim() }
    dispatch(saveProduct({ id, body }))
  }

  function remove() {
    if (id && confirm('刪除產品會一併刪除它的所有腳本，確定嗎？')) dispatch(deleteProduct(id))
  }

  return (
    <>
      <PageHead>
        <h1>{id ? '編輯產品' : '新增產品'}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {id && (
            <Button variant="danger" onClick={remove}>
              刪除
            </Button>
          )}
          <Button onClick={() => navigate(-1)}>取消</Button>
          <Button variant="primary" disabled={saving || !form.sku.trim() || !form.name.trim()} onClick={save}>
            儲存
          </Button>
        </div>
      </PageHead>

      <div className="grid gap-4 min-[901px]:grid-cols-2">
        <Panel>
          <h2>基本資料</h2>
          <Field label="SKU">
            <input value={form.sku} onChange={(e) => update({ sku: e.target.value })} />
          </Field>
          <Field label="名稱">
            <input value={form.name} onChange={(e) => update({ name: e.target.value })} />
          </Field>
          <Field label="系列">
            <input value={form.series} onChange={(e) => update({ series: e.target.value })} />
          </Field>
          <Field label="價格（NT$）">
            <NumberInput value={form.price} onChange={(price) => update({ price })} min="0" />
          </Field>
          <Field label="素材檔名（一行一個；有設定 S3 時可在產品頁上傳）">
            <ListInput value={form.assets} onChange={(assets) => update({ assets })} />
          </Field>
        </Panel>
        <Panel>
          <h2>給 AI 的內容依據</h2>
          <p className="text-xs text-muted">AI 只會用這裡的資訊，不會自己編規格。寫得越具體，腳本越好。</p>
          <Field label="賣點">
            <ListInput
              value={form.selling_points}
              onChange={(selling_points) => update({ selling_points })}
              placeholder={'輕薄透氣\n無鋼圈'}
            />
          </Field>
          <Field label="可宣稱的事實（材質、尺寸、數據）">
            <ListInput value={form.facts} onChange={(facts) => update({ facts })} rows={4} />
          </Field>
          <Field label="使用情境">
            <ListInput
              value={form.target_scenarios}
              onChange={(target_scenarios) => update({ target_scenarios })}
              placeholder={'上班\n夏天'}
            />
          </Field>
          <Field label="不能說的話（禁用宣稱）">
            <ListInput
              value={form.forbidden_claims}
              onChange={(forbidden_claims) => update({ forbidden_claims })}
              placeholder={'矯正\n豐胸'}
            />
          </Field>
        </Panel>
      </div>
    </>
  )
}
