# Shuāng 腳本工作室

產品資料 → LLM 產出腳本與分鏡 → 自動檢查 → 多人審核 → 匯出分鏡表／AI 提示詞

- 前端：React 19 + TypeScript + Vite、Tailwind CSS 4、Redux Toolkit + redux-saga
- 後端：FastAPI（Python 3.12+）、SQLAlchemy 2
- 資料庫：PostgreSQL（分鏡存 JSONB）
- LLM：在網頁上管理多個模型，可以一次選多個並排比較。支援 OpenAI、Anthropic Claude、Gemini、OpenRouter、DeepSeek 等 OpenAI 相容服務，以及 Bedrock 和離線 mock
- 部署：單台 VM（GCP Compute Engine）+ Docker Compose + Caddy 自動 HTTPS

---

## 本機開發

首次啟動會自動建立一個「Mock（測試用）」模型當預設，不用 API key 就能把流程點一遍（產出是假資料）。要用真的模型，看下面「模型管理」。

```bash
cp .env.example .env
docker compose up --build
docker compose exec api python -m app.seed     # 品牌規範、模板、3 個範例產品
```

打開 http://localhost:5173

**不用 Docker**

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp ../.env.example .env        # 改 DATABASE_URL 指到你的 PostgreSQL
python -m app.seed
uvicorn app.main:app --reload --port 8000

cd ../frontend && npm install && npm run dev
```

測試：`cd backend && pytest`（預設 SQLite；設 `DATABASE_URL` 可對 PostgreSQL 跑）

## 模型管理

模型都在網頁的 **「模型」** 頁管理，團隊不用改程式也不用重新部署。

### 新增一個模型

1. **Vicky（有伺服器權限的人）**：把 API key 加到伺服器的 `.env`，然後套用：
   ```
   GEMINI_API_KEY=...
   ```
   ```bash
   docker compose -f docker-compose.prod.yml up -d    # 重新讀 .env
   ```
2. **團隊任何人**：模型頁 → 新增模型 → 點「快速套用」（OpenAI、Claude、Gemini、OpenRouter、DeepSeek）→ 填模型名稱 → 儲存 → 按 **測試**
3. 測試成功就能在產品頁選來用

API key **不會**存進資料庫，也不會傳到網頁。設定裡只記「環境變數名稱」（必須以 `_API_KEY` 結尾，所以不能指到資料庫密碼等其他機密）。

### 比較模型

- **產品頁**：「模型」可以複選，最多 4 個。每個模型會用**相同的開場類型**各產生 N 版，產完自動帶入並排比較
- **重寫鏡頭**時可以換別的模型重寫
- 某個模型失敗（例如 key 過期）不會影響其他模型，只會提示哪個模型失敗
- **模型頁統計**，可以依模板篩選：

| 欄位 | 意思 |
|---|---|
| 核准率 | 核准 ÷（核准＋退回） |
| 一次過關 | 產生時就沒有任何錯誤的比例（字數、禁用詞、秒數） |
| 需要手改 | 核准或退回前，有人手動改過的比例，越低越好 |
| 平均耗時、Token | 每支腳本的平均值 |
| 每支成本 | 依你在模型設定裡填的單價估算 |
| 常見退回原因 | 前 3 名 |

每支腳本都會記錄是哪個模型產生的。有產出紀錄的模型不能刪除（避免統計消失），只能停用。

### 給團隊的建議

- 樣本少時核准率波動很大，每個模型至少審過 10–20 支再下結論
- 比較時固定同一個人審，或至少同一套標準，否則比較的是審核人而不是模型
- 換 prompt 會影響結果。`prompt_version` 有記錄，改 prompt 時記得加版號

### 開發者：加一種新的 provider

`backend/app/llm/` 裡：

1. 寫一個 class，實作 `generate_script(system, user, context) -> LLMResult`（參考 `anthropic_provider.py`，大約 50 行）
2. 在 `registry.py` 的 `PROVIDERS` 註冊

前端會自動出現在 provider 選單。大部分新服務都有 OpenAI 相容端點，直接用 `openai` provider 填 Base URL 就好，不用寫程式。

> ⚠️ 正式使用前，先把 seed 產品的 `facts` 換成真實資料。Prompt 規定模型「只能用產品資料裡的事實」，佔位文字會被原樣寫進腳本。

---

## 部署到 GCP VM

### 1. 開機器

- Compute Engine → 建立 VM
  - 機型：**e2-small**（2 GB RAM）就夠。e2-micro 記憶體不夠 build 前端
  - 區域：`asia-east1`（彰化）
  - OS：Debian 12 或 Ubuntu 24.04，磁碟 20 GB
  - 防火牆：勾選「允許 HTTP」「允許 HTTPS」
- VPC 網路 → IP 位址 → 把這台 VM 的外部 IP **改成靜態**（不然重開機會換 IP）

### 2. 裝 Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
```

### 3. 放程式碼、設定、啟動

```bash
sudo mkdir -p /opt && sudo chown $USER /opt
cd /opt && git clone <你的 repo> shuang-script-studio   # 或 scp 上傳 zip
cd shuang-script-studio
cp .env.example .env
nano .env
```

`.env` 至少要填：

```
OPENAI_API_KEY=sk-...          # 要用哪些服務就填哪些 key，模型在網頁上設定
APP_PASSWORD=<團隊共用密碼>
POSTGRES_PASSWORD=<openssl rand -hex 24 產生>
SITE_ADDRESS=studio.你的網域.com
```

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec api python -m app.seed   # 只有第一次
```

### 4. 網域與 HTTPS

在網域 DNS 加一筆 **A 記錄**：`studio.你的網域.com → VM 靜態 IP`。Caddy 會自動申請並續期 Let's Encrypt 憑證。

還沒有網域的話，可以先設 `SITE_ADDRESS=:80`，用 `http://<IP>` 測試。但這樣密碼是明文傳輸，**正式使用一定要有網域和 HTTPS**。

### 5. 備份（強烈建議）

```bash
crontab -e
# 每天凌晨 3 點備份，保留 14 天
0 3 * * * /opt/shuang-script-studio/scripts/backup.sh >> /var/log/shuang-backup.log 2>&1
```

備份檔存在 VM 的 `backups/`。VM 磁碟壞掉時備份也會一起不見，建議把 `scripts/backup.sh` 最後的 `gsutil cp` 打開，同步一份到 GCS bucket。

還原：

```bash
docker compose -f docker-compose.prod.yml exec -T db pg_restore -U shuang -d shuang --clean /backups/shuang-XXXX.dump
```

### 6. 更新版本

```bash
cd /opt/shuang-script-studio && git pull
docker compose -f docker-compose.prod.yml up -d --build
```

資料庫新增的欄位會在啟動時自動補上，舊資料不受影響。

### 架構

```
使用者 ──HTTPS──▶ Caddy (web 容器, 80/443)
                   ├─ /api/*  → api 容器 (uvicorn ×2 workers)
                   │             └─ db 容器 (PostgreSQL, 不對外)
                   └─ 其他    → React 靜態檔
```

只有 80 和 443 對外開放。資料庫只有 api 容器連得到。

---

## 多人同時編輯

每支腳本有版本號 `version`，每次修改、核准、退回都會加 1。

| 情況 | 系統行為 |
|---|---|
| 你在改，別人先存了 | 你存檔時跳出衝突視窗，逐欄列出「對方的版本 vs 你的修改」，可以選**載入最新版**、**用我的版本覆蓋**或**先不處理** |
| 你在改，別人存了（你還沒存） | 頁面每 20 秒，以及切回分頁時，會檢查更新。偵測到就顯示紅色提示列，可以先比對差異 |
| 你沒在改，別人存了 | 自動載入最新版，並跳出提示 |
| 你要核准或退回，但頁面不是最新的 | 擋下來，請你先載入最新版看過，避免核准沒看過的內容 |
| 兩個請求剛好同一瞬間送出 | 資料庫層用 `UPDATE ... WHERE version = 舊版本` 擋住，後到的會收到衝突 |

留言不會改版本號，所以留言不會造成衝突。

**請大家在右上角「審核人」填名字**，衝突提示才會顯示「Alice 已經修改過」，不然只會顯示「其他人」。

---

## 流程與設計

### 資料流

1. **產品資料**：手動新增或 CSV 匯入。清單欄位用 `|` 分隔，範例見 `samples/products.csv`
2. **生成**：每個版本用不同開場類型（痛點、情境、提問、反差、事實），平行呼叫 LLM
3. **Prompt 組成**（`backend/app/llm/prompts.py`）
   - 品牌規範 + 硬性規則：只能用給定事實、不能用禁用詞、配音不能超過字數、人物穿著一律標實拍
   - **回饋迴圈**：同模板最近被退回的原因統計，加上退回時寫的備註
   - **Few-shot**：同模板最近核准的版本，優先挑其他產品的，避免抄同一款的文案
4. **自動檢查**（`backend/app/validation.py`）
   - 錯誤（會擋核准）：配音超過「秒數 × 4.5 字」、出現禁用詞、總秒數不符模板
   - 提醒：字卡太長、AI 生成的鏡頭描述了人物穿著、引用不存在的素材
5. **審核**：逐鏡頭編輯，字數即時計算 → 儲存後重新檢查 → 核准，或選原因退回
6. **重寫**：整支或單一鏡頭重寫都會產生新版本，並記錄是從哪一版改的。單鏡頭重寫時，只換掉那一個鏡頭，其他鏡頭維持原樣
7. **匯出**：分鏡表 CSV（含 BOM，用 Excel 開中文不會亂碼），以及 AI 鏡頭的提示詞 JSON

### 狀態

```
in_review ──核准──▶ approved ──標記匯出──▶ exported
    │                   │
   退回                複製一版來改 → 新的 in_review
    ▼
 rejected ──手動修改後──▶ in_review
```

### 鏡頭來源 `source`

| 值 | 意思 | 下一階段 |
|---|---|---|
| `ai_generate` | 產品靜物、布料特寫、情境（人物不露出內衣） | 送影片模型 |
| `real_footage` | 人物穿著、上身、試穿 | 實拍 |
| `template` | Logo、價格卡、CTA | Remotion／ffmpeg 套版 |

---

## 選用：Amazon Bedrock、S3

- Bedrock：在模型頁新增，provider 選 Bedrock，「Base URL／區域」填 AWS 區域
- S3：`.env` 設 `S3_BUCKET=<bucket>`，產品頁才會出現素材上傳
- 憑證走 boto3 預設鏈：可以用 `AWS_PROFILE`，或在 EC2/ECS 上用 IAM Role
- 需要的 IAM 權限：`bedrock:InvokeModel`；S3 另外需要 `s3:PutObject` 和 `s3:GetObject`
- S3 bucket 的 CORS 要允許你的前端網域對 bucket 發 `PUT` 和 `GET`

## 技術決策

每一項都寫了**決策、原因、放棄了什麼**，以及**什麼時候該重新考慮**。之後要改架構時，先看當初為什麼這樣選。

### 總覽

| # | 主題 | 決策 | 一句話原因 |
|---|---|---|---|
| 1 | 技術棧 | React + TS／FastAPI／PostgreSQL | 團隊熟悉、型別安全、LLM 生態在 Python |
| 2 | 分鏡儲存 | 存成 JSONB，不拆成 shots 表 | 分鏡永遠整支讀寫，格式還在變 |
| 3 | LLM 抽象層 | 自己寫薄介面，不用 LangChain、LangGraph | 只需要「一次呼叫拿 JSON」，框架的功能用不到 |
| 4 | 結構化輸出 | 強制 tool call + Pydantic 驗證 + 重試一次 | 比要求「請回傳 JSON」穩定得多 |
| 5 | 模型設定 | 設定存資料庫，API key 只放 `.env` | 團隊能自己換模型，金鑰不外流 |
| 6 | 多模型比較 | 同開場類型、失敗互不影響、每支記錄指標 | 比較要公平，也要有數據 |
| 7 | 自動檢查 | 程式規則，不讓 LLM 自己檢查 | 確定、免費、可解釋 |
| 8 | 品質改善 | Few-shot + 退回原因寫進 prompt | 不用訓練就能越用越好 |
| 9 | 版本管理 | 重寫產生新列（`parent_id`）；核准後不能改 | 保留歷程，核准內容不會被偷改 |
| 10 | 同時編輯 | 樂觀鎖（版本號），不鎖定、不即時協作 | 衝突少，實作簡單又安全 |
| 11 | 更新通知 | 每 20 秒輪詢 + 切回分頁時檢查 | 不需要 WebSocket 就夠用 |
| 12 | 登入 | 一組共用密碼 | MVP 階段人少，先讓流程跑起來 |
| 13 | 部署 | 單台 GCP VM + Docker Compose + Caddy | 便宜、好懂、一個指令更新 |
| 14 | 資料庫遷移 | 啟動時自動補欄位，暫不用 Alembic | 目前只有新增欄位，夠用 |
| 15 | 預設模式 | 首次啟動有 Mock 模型 | 沒有 key 也能試用和開發 |
| 16 | 匯出 | 分鏡表 CSV + AI 提示詞 JSON | 和下一階段（拍攝、影片生成）解耦 |
| 17 | 前端 | Tailwind 自製元件（不用 UI 套件）、Redux Toolkit + redux-saga | 樣式自己掌握，非同步流程集中在 saga |

---

### 1. 技術棧：React + TypeScript／FastAPI／PostgreSQL

- **原因**
  - 前端用 React + TS（2026-12 從 Vue 3 改寫）。審核介面的表單和狀態多，TS 能在編譯時抓到欄位打錯
  - 後端用 Python，因為各家 LLM 的官方 SDK 都以 Python 支援最完整、更新最快。FastAPI 搭配 Pydantic，request 驗證和 LLM 輸出驗證可以用同一套 schema
  - PostgreSQL 有 JSONB（見 #2）、可靠的交易與 row lock（見 #10），也有 advisory lock，可以避免多個 worker 同時建表
- **放棄**：Node 全端（前後端同語言），但 LLM 生態和 Pydantic 的便利性較弱
- **何時重新考慮**：不太需要。這是最不容易變的一層

### 2. 分鏡存成 JSONB，不拆成 `shots` 表

- **原因**
  - 分鏡永遠以「整支腳本」為單位讀寫：產生、編輯、重寫、匯出都是整組。拆表只會多出 join 和批次更新
  - LLM 輸出的格式還在調整，JSONB 加欄位不用改 schema
  - 格式由 Pydantic 的 `Shot` 把關，寫入前一定驗證過
- **放棄**：沒辦法用 SQL 直接查「所有含某字卡的鏡頭」（JSONB 可以查，但比較麻煩）
- **何時重新考慮**：需要跨腳本搜尋、統計單一鏡頭，或要讓不同人分別編輯同一支腳本的不同鏡頭時

### 3. LLM 抽象層：自己寫薄介面，不用 LangChain、LangGraph

- **原因**
  - 這個工具每次產生只是**一次呼叫**：prompt 進去、JSON 出來。框架的強項，例如 chain、agent、RAG、記憶、狀態圖，這裡都用不到
  - 介面約 20 行，每個 provider 約 50 行。出問題時送了什麼、收到什麼一目了然；框架多好幾層抽象，除錯要追進原始碼
  - 有幾個細節需要精準控制：強制 tool call、不支援 temperature 時自動重送、token 數與耗時。框架對各 provider 的支援程度不一
  - 依賴少：LangChain 過去幾次大改版都有 breaking change，官方 SDK 穩定得多
- **放棄**：框架現成的大量 provider 整合、tracing 生態
- **何時重新考慮**
  - 想一次接很多家模型 → 加一個 **LiteLLM** provider（放進現有介面就好，不用改其他程式）
  - 流程變成多步驟 agent（產生 → 自我檢查 → 修改的迴圈、串影片 API 有分支與重試）→ 考慮 **LangGraph**
  - 想看每次呼叫的完整紀錄 → 接 **Langfuse** 這類 tracing 工具，不需要 LangChain
- **重點**：`LLMProvider` 是一個接縫，之後換框架只是在 `registry.py` 多註冊一個 provider，其餘程式不受影響，而且可以在模型頁和舊做法並排比較

### 4. 結構化輸出：強制 tool call + Pydantic 驗證 + 重試一次

- **原因**
  - 只在 prompt 寫「請回傳 JSON」，模型偶爾會加說明文字、漏欄位或格式跑掉
  - 強制 tool call（OpenAI 的 `tool_choice`、Anthropic 的 `tool_choice: tool`、Bedrock 的 `toolChoice`）是各家都支援、最穩定的做法
  - 拿到後再用 Pydantic 驗證，格式不對就自動重試一次。驗證規則和 API schema 是同一份程式碼
- **放棄**：各家專屬的 structured output 模式（例如 OpenAI 的 strict JSON schema）。它更嚴格，但每家寫法不同，且要求所有欄位必填
- **何時重新考慮**：某個模型格式錯誤率明顯偏高時，可以只針對那個 provider 改用它的 strict 模式

### 5. 模型設定存資料庫，API key 只放 `.env`

- **原因**
  - 團隊要能自己試不同模型，不能每次都找工程師改 `.env` 重新部署
  - API key 是機密：存進資料庫，備份檔、截圖、API 回應都可能外流。所以設定只記「環境變數名稱」，key 本身留在伺服器
  - 變數名稱必須以 `_API_KEY` 結尾，避免有人把設定指向 `POSTGRES_PASSWORD`，再配上自訂 Base URL 把機密送出去
  - Base URL 必須是 https（本機服務例外）
- **放棄**：團隊無法自己新增「新服務」的 key，仍需要有伺服器權限的人加到 `.env`
- **已知風險**：知道共用密碼的人，能把已設定的 key 搭配任意 https Base URL 使用。所以密碼只給信任的人（見 #12）
- **何時重新考慮**：人多或有外部協作者時，改成個人帳號加角色權限，只有管理員能改模型設定；或把 key 移到 GCP Secret Manager

### 6. 多模型比較：同開場類型、失敗互不影響、每支記錄指標

- **原因**
  - **公平**：每個模型用同一組開場類型產生，比較的是模型差異，不是題目差異
  - **失敗互不影響**：用 `asyncio.gather(return_exceptions=True)` 平行呼叫。某個模型 key 過期，其他模型照樣產出，只提示哪個失敗
  - **有數據才能決策**：每支腳本記錄模型、耗時、token、產生當下的錯誤數。統計頁算出核准率、一次過關率、手改率、成本
  - 有產出紀錄的模型不能刪除，只能停用，避免統計消失
- **放棄**：沒有做 A/B 盲測（審核人看得到是哪個模型產的）
- **何時重新考慮**：想避免審核人偏好特定模型時，可以在比較頁隱藏模型名稱，核准後才揭曉

### 7. 自動檢查用程式規則，不讓 LLM 自己檢查

- **原因**
  - 配音字數、禁用詞、總秒數都是**確定的規則**，用程式檢查 100% 一致、免費、立即，而且能清楚說明「哪裡錯」
  - 讓 LLM 自我檢查要多一次呼叫、多花錢，結果也不保證一致
  - 錯誤會擋核准，提醒不會，人仍然是最後把關
- **放棄**：語氣、品牌調性這類主觀判斷，程式規則抓不到
- **何時重新考慮**：退回原因裡「語氣不對」「太硬銷」佔多數時，可以加一個 LLM 評審步驟，但只當提醒、不擋核准

### 8. 品質改善：Few-shot + 退回原因寫進 prompt，不做 fine-tuning

- **原因**
  - 每次產生都會帶入：同模板最近**核准**的範例（優先挑其他產品，避免抄文案），以及最近**退回**的原因統計與備註
  - 不用訓練、不用額外資料管線，審核越多，產出越貼近團隊標準
  - 退回時必選原因標籤，就是為了讓回饋可以結構化、累積
- **放棄**：fine-tuning 的效果上限較高
- **何時重新考慮**：累積數百支核准腳本，且 prompt 調整已經遇到瓶頸時
- **注意**：改 prompt 要更新 `PROMPT_VERSION`，統計才能比較改版前後

### 9. 版本管理：重寫產生新列，核准後不可直接修改

- **原因**
  - 整支或單一鏡頭重寫都產生**新腳本**，用 `parent_id` 連回原版。舊版保留，可以比較、可以回頭
  - 單鏡頭重寫時，伺服器**只採用模型改的那一鏡**，其他鏡頭用原本的。模型即使被要求「其他不要動」，偶爾還是會改到
  - 已核准的腳本不能直接改，要「複製一版來改」。核准紀錄對應的永遠是當時看到的內容
- **放棄**：資料列會比較多（對這個規模不是問題）
- **何時重新考慮**：不太需要

### 10. 同時編輯：樂觀鎖，不鎖定、不即時協作

- **原因**
  - 實際情況是「偶爾兩人打開同一支」，不是一起打字。衝突少，所以適合樂觀鎖：先讓大家改，存檔時才檢查
  - 用 SQLAlchemy 的 `version_id_col`，每次 UPDATE 都會帶 `WHERE version = 舊版本`。兩個請求即使在同一毫秒送出，資料庫層也會擋下後到的那個
  - 衝突時把伺服器的最新版本一起回傳，前端逐欄列出差異，讓使用者自己選要載入最新版還是覆蓋
  - 核准和退回也要帶版本號，避免核准沒看過的內容
- **放棄**
  - **悲觀鎖**（打開就鎖住）：有人開著頁面離開，就會卡住別人
  - **即時協作**（Google Docs 式，CRDT 或 OT）：實作複雜度高一個數量級，這個情境用不到
- **何時重新考慮**：經常有多人同時編輯同一支腳本時

### 11. 更新通知：每 20 秒輪詢 + 切回分頁時檢查

- **原因**
  - 只需要「別人改了，提醒我」，不需要即時看到對方打字
  - 輪詢只在分頁可見時進行，請求量很小，不用為了 WebSocket 處理連線管理、反向代理設定、斷線重連
  - 沒有未存修改就自動載入最新版；有未存修改就顯示提示列，不會蓋掉使用者正在改的內容
- **放棄**：最多會有 20 秒延遲（真正存檔時樂觀鎖仍會擋，不會出錯）
- **何時重新考慮**：要做「誰正在看這支腳本」的在線狀態，或即時協作時，改用 WebSocket 或 SSE

### 12. 登入：一組共用密碼

- **原因**：MVP 階段使用者是少數信任的團隊成員，先讓流程跑起來驗證價值。審核人名字自己填，用來顯示衝突提示和審核紀錄
- **放棄**：無法確認操作者身分，無法分權限，離職的人要換密碼
- **何時重新考慮**：超過 3–5 人、有外部協作者，或需要「只有特定人能核准」時，改成個人帳號（例如 Google 登入）加角色權限。這是目前最優先的升級項目

### 13. 部署：單台 GCP VM + Docker Compose + Caddy

- **原因**
  - 幾個人使用，一台 e2-small（約 US$13–15／月，依區域而定）就夠
  - Docker Compose 一個指令啟動、更新，本機和正式環境設定幾乎一樣
  - Caddy 自動申請、續期 HTTPS 憑證，同時當反向代理：前端和 `/api` 同網域，不用處理 CORS
  - 資料庫不對外開放，只有 API 容器連得到
- **放棄**
  - **Cloud Run + Cloud SQL**：免管機器，但 Cloud SQL 最便宜的方案也比整台 VM 貴，設定也多
  - **Zeabur、Render 等 PaaS**：更省事，但你們選了自己的 VM
  - **高可用**：VM 掛了服務就停。所以有每日備份，建議同步到 GCS
- **何時重新考慮**：需要不停機、使用者多到一台不夠，或不想自己管機器和備份時，改 Cloud Run + Cloud SQL

### 14. 資料庫遷移：啟動時自動補欄位，暫不用 Alembic

- **原因**：到目前為止的 schema 變動都只是新增欄位或新表。啟動時 `create_all` 建新表，`_LATE_COLUMNS` 補新欄位，部署不需要額外步驟。多個 worker 同時啟動時，用 PostgreSQL advisory lock 避免互相衝突
- **放棄**：沒辦法處理改欄位型別、改名、刪欄位、搬資料
- **何時重新考慮**：**第一次需要改既有欄位時，就改用 Alembic**，不要再往 `_LATE_COLUMNS` 加東西

### 15. 首次啟動有 Mock 模型

- **原因**：沒有任何 API key 也能把整個流程點一遍，給團隊試用介面、開發測試都不花錢。Mock 是確定性的輸出，適合自動化測試
- **放棄**：沒有。Mock 只是其中一個模型，可以停用或改預設
- **注意**：頁首會顯示目前預設模型；是 Mock 時以黃色提醒

### 16. 匯出：分鏡表 CSV + AI 提示詞 JSON

- **原因**
  - 這個工具只負責到「腳本核准」，下一階段（實拍、AI 影片生成、剪輯）用什麼工具還不確定，所以輸出通用格式，不綁特定影片服務
  - CSV 加 BOM，Excel 開啟中文不會亂碼（攝影師、剪輯師最常用 Excel）
  - 提示詞 JSON 只包含 `ai_generate` 鏡頭，下一階段接影片 API 時直接讀
- **何時重新考慮**：決定好影片生成服務後，可以直接在系統裡串接，不用手動下載

### 17. 前端：Tailwind 自製元件、Redux Toolkit + redux-saga

- **樣式**：用 Tailwind CSS，不用 UI 套件。顏色和字型定義在 `style.css` 的 `@theme`，按鈕、標籤、對話框等共用元件都在 `components/`，一個元件一個檔案（相關的放一起，例如 `Modal` 和 `ModalActions`）
- **狀態**：`src/store/` 依功能拆成 slice，`index.ts` 建立 store。slice 只管狀態怎麼變，呼叫 API、輪詢、換頁都放在 `src/sagas/`，檔名和功能對應
- **import 路徑**：跨資料夾用 `@/`（等於 `src/`），同資料夾用 `./`
- **API**：`service/api/index.ts` 匯出唯一的 `api` 物件，endpoint 依功能分檔，用法是 `api.products.list()`、`api.scripts.get(id)`
- **型別**：`interface` 放 `interface.ts`，`type` 放 `types.ts`
- **什麼放 store**：伺服器資料、跨元件或 saga 會用到的狀態。只有單一頁面用到的（篩選條件、對話框開關）留在元件的 `useState`
- **放棄**：現成元件（日期選擇器、表格排序等）；Tailwind 4 需要較新的瀏覽器（Safari 16.4、Chrome 111、Firefox 128 以上）

### 其他小決策

- **同步 SDK + `asyncio.to_thread`**：各家 SDK 的同步版本最穩定。在 thread 裡呼叫，也能平行產生多個版本，不用把整個後端改成 async 資料庫存取
- **S3 presigned URL 直傳**：上傳的檔案不經過 API，伺服器不用處理大檔。這是選用功能；在 GCP 上如果需要，可以改寫 `storage.py` 接 GCS，介面相同
- **配音語速每秒 4.5 字**：台灣中文配音常見的語速。可以用 `VO_CHARS_PER_SECOND` 調整

---

## 專案結構

```
backend/app/
  main.py              FastAPI 入口、auth
  config.py            環境變數
  db.py                連線、建表、自動補欄位
  models.py            Product, BrandGuide, VideoTemplate, Script(version), Review
  schemas.py           Pydantic schema（含 LLM 輸出格式）
  generation.py        組 prompt、呼叫 LLM、回饋迴圈、few-shot
  validation.py        自動檢查規則
  profiles.py          模型設定 → provider、讀 API key、首次啟動建立預設模型
  llm/
    base.py            LLMProvider 介面、ModelSpec、LLMResult
    registry.py        provider 註冊表
    openai_provider.py OpenAI 與相容服務（Gemini、OpenRouter、DeepSeek…）
    anthropic_provider.py, bedrock.py, mock.py
    prompts.py
  routers/             products, scripts（含衝突處理）, models（模型管理、測試、統計）, settings
frontend/
  src/views/           產品、審核、並排比較、佇列、模型、設定
  src/components/      ShotCard, ConflictDialog, Button, Modal, ...（一個元件一個檔案）
  src/service/api/     index.ts（api singleton）、client.ts（送請求）、各功能的 endpoint
  src/service/session.ts  登入 token、審核人名字
  src/store/           index.ts（建立 store）、各功能的 slice
  src/sagas/           各功能的非同步流程
  src/interface.ts, types.ts  所有 interface / type
  Dockerfile, Caddyfile
docker-compose.yml       本機開發
docker-compose.prod.yml  正式環境（GCP VM）
scripts/backup.sh        每日備份
```

## 之後可以加

- 個人帳號（例如 Google 登入），取代共用密碼與自填名字
- 正式的 Alembic migration（目前用啟動時自動補欄位撐著）
- 退回原因統計：比較 prompt 改版前後的核准率（`prompt_version` 已有記錄）
- 接影片生成 API：讀 `export-prompts.json`，只處理 `ai_generate` 鏡頭
