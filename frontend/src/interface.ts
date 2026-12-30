import type { ModelDraft, ScriptStatus, ShotSource, TemplateDraft } from './types'

// ---- API data ----

export interface Product {
  id: number
  sku: string
  name: string
  series: string
  price: number | null
  selling_points: string[]
  facts: string[]
  target_scenarios: string[]
  forbidden_claims: string[]
  assets: string[]
  status_counts: Partial<Record<ScriptStatus, number>>
}

export interface Beat {
  name: string
  seconds: number | null
  guidance: string
}

export interface VideoTemplate {
  id: number
  name: string
  total_seconds: number
  aspect_ratio: string
  beats: Beat[]
  notes: string
}

export interface BrandGuide {
  id?: number
  brand_name: string
  slogan: string
  tone: string
  visual_style: string
  banned_words: string[]
  notes: string
}

export interface Shot {
  idx: number
  seconds: number
  source: ShotSource
  beat: string
  visual: string
  camera: string
  on_screen_text: string
  voiceover: string
  asset_refs: string[]
}

export interface Issue {
  level: 'error' | 'warning'
  code: string
  message: string
  shot_idx: number | null
}

export interface Review {
  id: number
  action: 'approve' | 'reject' | 'comment' | 'export'
  reason_tags: string[]
  note: string
  reviewer: string
  created_at: string
}

export interface ScriptSummary {
  id: number
  product_id: number
  template_id: number
  parent_id: number | null
  title: string
  hook_variant: string
  total_seconds: number
  status: ScriptStatus
  edited: boolean
  version: number
  last_editor: string
  model_profile_id: number | null
  model_profile_name: string
  model_id: string
  latency_ms: number | null
  input_tokens: number | null
  output_tokens: number | null
  error_count: number
  warning_count: number
  created_at: string
  updated_at: string
}

export interface Script extends ScriptSummary {
  shots: Shot[]
  issues: Issue[]
  instruction: string
  prompt_version: string
  reviews: Review[]
  product_name: string
  template_name: string
  template_seconds: number
}

export interface AppConfig {
  vo_chars_per_second: number
  on_screen_text_max_chars: number
  reject_tags: string[]
  hook_variants: string[]
  default_model: { id: number; name: string; provider: string } | null
  s3_enabled: boolean
}

export interface ModelProfileInput {
  name: string
  provider: string
  model: string
  base_url: string
  api_key_env: string
  temperature: number | null
  max_tokens: number
  price_input_per_mtok: number | null
  price_output_per_mtok: number | null
  enabled: boolean
  notes: string
}

export interface ModelProfile extends ModelProfileInput {
  id: number
  is_default: boolean
  key_configured: boolean
  script_count: number
}

export interface ProviderInfo {
  id: string
  label: string
  needs_api_key: boolean
  base_url_hint: string
  model_hint: string
}

export interface ModelTestResult {
  ok: boolean
  message: string
  latency_ms: number | null
  input_tokens: number | null
  output_tokens: number | null
  sample: { title: string; first_shot: Shot } | null
}

export interface ModelStats {
  profile_id: number
  name: string
  provider: string
  model: string
  enabled: boolean
  total: number
  in_review: number
  approved: number
  rejected: number
  approval_rate: number | null
  clean_rate: number | null
  avg_initial_errors: number | null
  edited_rate: number | null
  avg_latency_ms: number | null
  avg_input_tokens: number | null
  avg_output_tokens: number | null
  est_cost_per_script_usd: number | null
  top_reject_tags: [string, number][]
}

export interface GenerateResult {
  scripts: ScriptSummary[]
  errors: { profile: string; message: string; failed: number }[]
}

// ---- API errors ----

export interface VersionConflict {
  code: 'version_conflict'
  message: string
  current: Script
}

// ---- store ----

export interface Toast {
  message: string
  kind?: 'ok' | 'err'
}

export interface ProductsState {
  items: Product[]
  loading: boolean
  current: Product | null // the product being viewed or edited
  saving: boolean
  uploading: boolean
}

export interface GenerateRequest {
  productId: number
  template_id: number
  count: number
  hooks: string[]
  instruction: string
  models: number[]
}

export interface ScriptsState {
  queue: ScriptSummary[]
  productId: number | null // whose versions are in productScripts
  productScripts: ScriptSummary[]
  compareIds: number[] // versions ticked for comparison
  generatingFor: number[] // products with a generation running
  compared: Script[]
}

export interface MyEdits {
  title: string
  shots: Shot[]
}

export interface ScriptReviewState {
  id: number | null
  script: Script | null // as saved on the server
  title: string
  shots: Shot[]
  dirty: boolean // title/shots have unsaved edits
  busy: boolean
  comment: string
  assets: string[]
  lineage: ScriptSummary[]
  conflict: { message: string; current: Script; mine: MyEdits | null } | null
  newerOnServer: Script | null // someone saved while I have unsaved edits
}

export interface ModelsState {
  profiles: ModelProfile[]
  providers: ProviderInfo[]
  stats: Record<number, ModelStats> // by profile id
  statsTemplateId: number | null // null = all templates
  tests: Record<number, ModelTestResult | 'running'> // by profile id
  draft: ModelDraft | null // the add/edit dialog is open while this is set
  saving: boolean
}

export interface SettingsState {
  brand: BrandGuide // includes unsaved edits
  templates: VideoTemplate[]
  draft: TemplateDraft | null // the template form is open while this is set
}

// ---- components ----

export interface LazyFieldProps {
  value: string
  onCommit: (value: string) => void
}

export interface ListInputProps {
  value: string[]
  onChange: (value: string[]) => void
  placeholder?: string
  rows?: number
}

export interface ShotCardProps {
  shot: Shot
  issues: Issue[]
  readonly: boolean
  charsPerSecond: number
  textMax: number
  assets: string[]
  busy: boolean
  onChange: (patch: Partial<Shot>) => void
  onRegenerate: () => void
  onRemove: () => void
  onMoveUp: () => void
}

export interface RejectDialogProps {
  tags: string[]
  onSubmit: (tags: string[], note: string) => void
  onCancel: () => void
}

export interface ConflictDialogProps {
  message: string
  current: Script // what's on the server now
  mine: MyEdits | null // my unsaved edits (null for approve/reject)
  onLoadLatest: () => void
  onOverwrite: () => void
  onCancel: () => void
}

export interface ConflictDiff {
  idx: number
  field: string
  theirs: string
  mine: string
}

// ---- pages ----

export interface RegenDraft {
  shotIdx: number | null // null = the whole script
  instruction: string
  modelId: number | null // null = same model
}
