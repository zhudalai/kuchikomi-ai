# mov 口コミ分析 AI — アーキテクチャ設計書

## 1. 概要

本プロジェクトは、mov 株式会社の口コミ分析 AI システムの PoC（Proof of Concept）である。
日本語の口コミテキストを自動分析し、感情・評価ポイント・キーワードを抽出。
さらに、RAG パイプラインによる Q&A と、返信文案の自動生成を提供する。

## 2. 技術スタック

| レイヤー | 技術 | 選定理由 |
|---------|------|---------|
| **ランタイム** | Node.js 22 | LTS バージョン、TypeScript ネイティブ対応、高速な非同期 I/O |
| **言語** | TypeScript (strict) | 型安全性による開発効率向上、IDE 補完の活用 |
| **AI オーケストレーション** | Mastra | エージェント・ワークフロー・ツールの統合フレームワーク。Langfuse 連携付き |
| **LLM プロバイダー** | OpenRouter | 複数モデルへの単一 API アクセス。コスト最適化とフォールバックが容易 |
| **LLM モデル** | OWL Alpha / Nemotron / Laguna | 高精度・高速・日本語特化の 3 モデルを使い分け |
| **API フレームワーク** | Hono | 軽量・高速。TypeScript との親和性が高い |
| **データベース** | PostgreSQL + pgvector | ベクトル検索とリレーショナル検索の統合。運用実績豊富 |
| **ベクトル検索** | pgvector (cosine) | PostgreSQL の拡張機能。追加インフラ不要 |
| **Observability** | Langfuse | LLM アプリケーション向けのトレース・スコア・プロンプト管理 |
| **評価** | Promptfoo | プロンプトの自動評価・A/B テスト |
| **コンテナ** | Docker Compose | 開発環境の統一。DB・Langfuse・アプリの一元管理 |

## 3. アーキテクチャ図

```
┌─────────────────────────────────────────────────────────┐
│                    クライアント                           │
│              (Rails アプリ / フロントエンド)               │
└──────────────────────┬──────────────────────────────────┘
                       │ HTTP/REST
                       ▼
┌─────────────────────────────────────────────────────────┐
│                  Hono API Server                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ /api/analyze  │  │  /api/qa     │  │ /api/ingest  │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  │
│         │                 │                  │          │
│  ┌──────▼─────────────────▼──────────────────▼───────┐  │
│  │              Mastra オーケストレーション            │  │
│  │  ┌────────────┐  ┌────────────┐  ┌────────────┐  │  │
│  │  │ Analysis   │  │ Q&A Agent  │  │  Workflow  │  │  │
│  │  │ Agent      │  │            │  │  Engine    │  │  │
│  │  └─────┬──────┘  └─────┬──────┘  └─────┬──────┘  │  │
│  │        │               │               │          │  │
│  │  ┌─────▼───────────────▼───────────────▼──────┐  │  │
│  │  │           LLM Router (OpenRouter)           │  │  │
│  │  │   owl-alpha → nemotron → laguna            │  │  │
│  │  └─────────────────┬──────────────────────────┘  │  │
│  └────────────────────┼─────────────────────────────┘  │
│                       │                                │
│  ┌────────────────────▼─────────────────────────────┐  │
│  │              Tools Layer                          │  │
│  │  ┌──────────────┐  ┌──────────────┐              │  │
│  │  │ Vector Query │  │  Embedding   │              │  │
│  │  │ Tool         │  │  Generator   │              │  │
│  │  └──────┬───────┘  └──────┬───────┘              │  │
│  └─────────┼─────────────────┼──────────────────────┘  │
└────────────┼─────────────────┼─────────────────────────┘
             │                 │
             ▼                 ▼
┌────────────────────┐  ┌────────────────────┐
│  PostgreSQL        │  │  Langfuse          │
│  (pgvector)        │  │  (Observability)   │
│  ┌──────────────┐  │  │  ┌──────────────┐  │
│  │ reviews      │  │  │  │ Traces       │  │
│  │ embeddings   │  │  │  │ Scores       │  │
│  │ metadata     │  │  │  │ Prompts      │  │
│  └──────────────┘  │  │  └──────────────┘  │
└────────────────────┘  └────────────────────┘
```

## 4. データフロー

### 4.1 口コミ分析フロー

```
口コミテキスト投入
    │
    ▼
[Step 1] テキスト前処理
    │  HTML タグ除去、正規化、個人情報マスク
    ▼
[Step 2] 感情分析 (LLM)
    │  OpenRouter → OWL Alpha → Nemotron (フォールバック)
    ▼
[Step 3] キーワード抽出
    │
    ▼
[Step 4] エンベディング生成 + DB 保存
    │  pgvector に INSERT
    ▼
[Step 5] 分析レポート生成
    │
    ▼
構造化レスポンス返却
```

### 4.2 Q&A フロー (RAG)

```
ユーザー質問
    │
    ▼
[1] 質問のエンベディング生成
    │
    ▼
[2] pgvector で類似口コミ検索 (top-K)
    │  shopId フィルタ + cosine similarity
    ▼
[3] 検索結果をコンテキストに含めて LLM で回答生成
    │
    ▼
根拠付き回答レスポンス
```

## 5. データモデル

### 5.1 reviews テーブル

```sql
CREATE TABLE kuchikomi_reviews (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id     UUID NOT NULL,
    shop_name   TEXT NOT NULL,
    review_text TEXT NOT NULL,
    reviewer_name TEXT,
    review_date TIMESTAMPTZ,
    category    TEXT DEFAULT 'restaurant',
    source      TEXT DEFAULT 'manual',

    -- 分析結果
    sentiment       TEXT,  -- positive | negative | neutral | mixed
    sentiment_score FLOAT,
    ratings         JSONB, -- { food, service, atmosphere, price, cleanliness }
    keywords        TEXT[],
    summary         TEXT,
    improvement_suggestions TEXT[],

    -- エンベディング (1536次元)
    embedding vector(1536),

    -- メタデータ
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ベクトルインデックス
CREATE INDEX idx_reviews_embedding
    ON kuchikomi_reviews
    USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100);

-- 店舗 ID インデックス
CREATE INDEX idx_reviews_shop_id
    ON kuchikomi_reviews (shop_id);
```

## 6. セキュリティ考慮事項

- API キーは `.env` ファイルで管理し、Git にコミットしない
- OpenRouter API キーは `OPENROUTER_API_KEY` 環境変数で管理
- Langfuse のシークレットキーは本番環境では変更必須
- 口コミデータに含まれる個人情報（電話番号等）は前処理でマスク
- 本番環境では HTTPS 必須

## 7. 今後の拡張計画

- [ ] Redis キャッシュ層の追加（頻繁なクエリの高速化）
- [ ] 非同期処理キュー（BullMQ / RabbitMQ）の導入
- [ ] 多言語対応（英語・中国語）
- [ ] リアルタイム分析 API（WebSocket）
- [ ] ダッシュボード UI の構築
- [ ] CI/CD パイプライン（GitHub Actions）
- [ ] Vercel / AWS へのデプロイ
