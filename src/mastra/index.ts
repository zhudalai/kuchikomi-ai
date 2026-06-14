/**
 * ============================================
 * アプリケーションエントリーポイント
 * ============================================
 *
 * 役割:
 * - PostgreSQL + pgvector への接続設定
 * - 全エージェント・ワークフローの初期化
 * - 開発サーバー起動時の初期化処理
 *
 * 環境変数:
 * - DATABASE_URL: PostgreSQL 接続文字列
 * - OPENROUTER_API_KEY: OpenRouter API キー
 */

import pg from "pg";
import dotenv from "dotenv";
import { generateEmbedding } from './services/llm-router.js';

// 環境変数の読み込み
dotenv.config();

const { Pool } = pg;

/**
 * PostgreSQL 接続プール（シングルトン）
 *
 * pgvector 拡張が有効なデータベースに接続する。
 * アプリケーション全体で同一プールを共有する。
 */
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5433/kuchikomi",
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
  max: 10,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});

/**
 * データベースの初期化
 *
 * pgvector 拡張の有効化、テーブル作成、
 * インデックス作成を行う。
 * アプリケーション起動時に一度だけ実行する。
 */
export async function initializeDatabase(): Promise<void> {
  const client = await pool.connect();
  try {
    // pgvector 拡張の有効化（競合を無視）
    try {
      await client.query("CREATE EXTENSION IF NOT EXISTS vector");
      console.log("[db] pgvector 拡張を有効化しました");
    } catch (e) {
      console.log("[db] pgvector 拡張の作成をスキップしました（既に存在する可能性があります）");
    }

    // 口コミテーブルの作成（競合を無視）
    try {
      await client.query(`
      CREATE TABLE IF NOT EXISTS kuchikomi_reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        shop_id TEXT NOT NULL,
        shop_name TEXT,
        review_text TEXT NOT NULL,
        category TEXT DEFAULT 'restaurant',
        reviewer_name TEXT,
        review_date TIMESTAMPTZ,
        -- 分析結果
        sentiment TEXT,
        sentiment_score REAL,
        ratings JSONB,
        keywords TEXT[],
        summary TEXT,
        reply_suggestion TEXT,
        -- エンベディング（1536次元）
        embedding vector(1536),
        -- メタデータ
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    console.log("[db] kuchikomi_reviews テーブルを作成しました");
    } catch (e) {
      console.log("[db] テーブル作成をスキップしました（既に存在します）");
    }

    // IVFFlat インデックスの作成（コサイン類似度）- 失敗しても続行
    try {
      await client.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS kuchikomi_embedding_idx ON kuchikomi_reviews USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100)`);
      console.log("[db] ベクトルインデックスを作成しました");
    } catch (e) { console.log("[db] ベクトルインデックス作成をスキップ"); }

    // shop_id インデックス - 失敗しても続行
    try {
      await client.query(`CREATE INDEX CONCURRENTLY IF NOT EXISTS kuchikomi_shop_id_idx ON kuchikomi_reviews (shop_id)`);
    } catch (e) { console.log("[db] shop_id インデックス作成をスキップ"); }

    console.log("[db] データベース初期化完了");

    // サンプルデータ投入（データが10件未満の場合のみ）
    const countResult = await client.query("SELECT COUNT(*) FROM kuchikomi_reviews");
    const count = parseInt(countResult.rows[0].count);
    if (count < 10) {
      console.log(`[seed] データが ${count} 件のみのため、サンプルデータを投入します...`);
      const seedReviews = [
        {shopId:"s1",shopName:"寿司 海風",text:"ネタが新鮮でシャリの温度もちょうど良かった。大将の人柄も良く、また来たいと思いました。"},
        {shopId:"s1",shopName:"寿司 海風",text:"フレッシュなネタが次々に並ぶのに感動。何を食べても美味しかったです。"},
        {shopId:"s1",shopName:"寿司 海風",text:"カウンター席でゆっくり食事ができて良い雰囲気でした。"},
        {shopId:"s1",shopName:"寿司 海風",text:"ネタは良いのに、混雑していて回転が少し遅くて残念でした。"},
        {shopId:"s1",shopName:"寿司 海風",text:"期待したが、お寿司のネタが少しくたびれていた。改善してほしい。"},
        {shopId:"s2",shopName:"ラーメン 龍",text:"豚骨スープが濃厚で、麺の茹で具合も完璧。チャーシューは柔らかくて口の中で溶ける。"},
        {shopId:"s2",shopName:"ラーメン 龍",text:"スープが冷たかったのが残念。麺も伸びていて、明らかに茹で置きされている感じ。"},
        {shopId:"s2",shopName:"ラーメン 龍",text:"量が多くておいしい。コスパ最強のラーメン店。評価5。"},
        {shopId:"s2",shopName:"ラーメン 龍",text:"行列ができているが待ち時間の価値あり。濃厚な豚骨スープがたまらない。"},
        {shopId:"s2",shopName:"ラーメン 龍",text:"並んでまで食べたくない。スープがくどく感じました。評価1。"},
        {shopId:"s3",shopName:"イタリアン ベッラ",text:"手作りのパスタが本当に美味しい。トマトソースは素材の味が生きている。"},
        {shopId:"s3",shopName:"イタリアン ベッラ",text:"雰囲気が落ち着いていて食べやすい。パスタの量が少し少ないかな。"},
        {shopId:"s3",shopName:"イタリアン ベッラ",text:"サービスが丁寧で、ワインの種類も豊富でした。また来たいです。"},
        {shopId:"s4",shopName:"焼肉 炎",text:"和牛の霜降り肉はレアで提供してくれるのが嬉しい。タレが甘辛くてご飯にも合う。"},
        {shopId:"s4",shopName:"焼肉 炎",text:"肉の質は良いが、値段が高い印象。コスパを求める人にはおすすめしにくい。"},
        {shopId:"s4",shopName:"焼肉 炎",text:"店内は広々としていて、煙がこもらない換気も良い。"},
        {shopId:"s5",shopName:"カフェ・ブルー",text:"コーヒーが香り高く、ケーキも美味しい。静かな空間で仕事がはかどった。"},
        {shopId:"s5",shopName:"カフェ・ブルー",text:"ラテアートが綺麗で写真映えする。雰囲気が良いのでデートにもおすすめ。"},
        {shopId:"s5",shopName:"カフェ・ブルー",text:"少し高いけど、味は満足。Wi-Fiが快適なので作業場所としても使える。"},
      ];
      for (const r of seedReviews) {
        try {
          const apiKey = process.env.OPENROUTER_API_KEY || '';
          const apiUrl = 'https://openrouter.ai/api/v1/embeddings';
          const apiBody = JSON.stringify({model: 'openai/text-embedding-3-small', input: r.text, dimensions: 1536});
          const embRes = await fetch(apiUrl, {
            method: 'POST',
            headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey},
            body: apiBody
          });
          const embData = await embRes.json() as any;
          const embedding: number[] = embData.data[0].embedding;
          const embStr = '[' + embedding.join(',') + ']';
          const posWords = ['美味しい', '最高', '満足', 'おすすめ', 'また', '感動', '絶品', '良い', '好き'];
          const negWords = ['残念', '高い', '少な', '遅い', '冷たい', 'まずい', '改善'];
          let sentiment = 'neutral';
          const pos = posWords.filter(w => r.text.includes(w)).length;
          const neg = negWords.filter(w => r.text.includes(w)).length;
          if (pos > neg) sentiment = 'positive';
          else if (neg > pos) sentiment = 'negative';
          const metaStr = JSON.stringify({source: 'seed', sentiment});
          const insertSql = 'INSERT INTO kuchikomi_reviews (shop_id,shop_name,review_text,category,sentiment,embedding,metadata) VALUES ($1,$2,$3,$4,$5,$6::vector,$7)';
          const insertParams = [r.shopId, r.shopName, r.text, 'restaurant', sentiment, embStr, metaStr];
          await pool.query(insertSql, insertParams);
        } catch (err: any) {
          console.error('[seed] Error:', r.shopName, (err?.message || '').substring(0, 60));
        }
      }
      console.log('[seed] サンプルデータ投入完了');
    } else {
      console.log(`[seed] データが ${count} 件存在するため、シードをスキップします`);
    }
  } catch (err) {
    console.error("[db] 初期化エラー:", err);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * サンプル口コミデータ
 */
const SEED_REVIEWS = [
  { shopId: "s1", shopName: "寿司 海風", text: "ネタが新鮮でシャリの温度もちょうど良かった。大将の人柄も良く、また来たいと思いました。" },
  { shopId: "s1", shopName: "寿司 海風", text: "フレッシュなネタが次々に並ぶのに感動。何を食べても美味しかったです。リピート確定！" },
  { shopId: "s1", shopName: "寿司 海風", text: "カウンター席でゆっくり食事ができて良い雰囲気。特にお刺身の盛り合わせは絶品でした。" },
  { shopId: "s1", shopName: "寿司 海風", text: "ちょっと混雑していて回転が少し遅かったけど、味は最高でした。" },
  { shopId: "s1", shopName: "寿司 海風", text: "期待して行きましたが、お寿司のネタが少しくたびれていた。改善してほしい。" },
  { shopId: "s2", shopName: "ラーメン 龍", text: "豚骨スープが濃厚で、麺の茹で具合も完璧。チャーシューは柔らかくて口の中で溶ける。" },
  { shopId: "s2", shopName: "ラーメン 龍", text: "スープが冷たかったのが残念。麺も伸びていて、明らかに茹で置きされている感じ。" },
  { shopId: "s2", shopName: "ラーメン 龍", text: "量が多くておいしい。コスパ最強のラーメン店。評価5！" },
  { shopId: "s2", shopName: "ラーメン 龍", text: "行列ができているが待ち時間の価値あり。濃厚な豚骨スープがたまらない。" },
  { shopId: "s2", shopName: "ラーメン 龍", text: "並んでまで食べたくない。スープがくどく感じました。評価1。" },
  { shopId: "s3", shopName: "イタリアン ベッラ", text: "手作りのパスタが本当に美味しい。トマトソースは素材の味が生きていて、アルデンテの茹で加減も申し分ない。" },
  { shopId: "s3", shopName: "イタリアン ベッラ", text: "雰囲気が落ち落ち着いていて食べやすい。パスタの量が少し少ないかな。" },
  { shopId: "s3", shopName: "イタリアン ベッラ", text: "サービスも丁寧で、ワインの種類も豊富でした。また来たいです。" },
  { shopId: "s4", shopName: "焼肉 炎", text: "和牛の霜降り肉はレアで提供してくれるのが嬉しい。タレが甘辛くてご飯にもお酒にも合います。" },
  { shopId: "s4", shopName: "焼肉 炎", text: "肉の質は良いですが、値段が高い印象。コスパを求める人にはおすすめしにくい。" },
  { shopId: "s4", shopName: "焼肉 炎", text: "店内は広々としていて、煙がこもらない換気も良い。" },
  { shopId: "s5", shopName: "カフェ・ブルー", text: "コーヒーが香り高く、ケーキも美味しい。静かな空間で仕事がはかどりました。Wi-Fiも快適。" },
  { shopId: "s5", shopName: "カフェ・ブルー", text: "ラテアートが綺麗で写真映えします。雰囲気が良いのでデートにもおすすめ。" },
  { shopId: "s5", shopName: "カフェ・ブルー", text: "少し高いけど、味は満足。Wi-Fiが快適なので作業場所としても使える。" },
];

async function seedDatabase(client: any) {
  for (const review of SEED_REVIEWS) {
    try {
      const embedding = await generateEmbedding(review.text);
      const embeddingStr = `[${embedding.join(",")}]`;

      const posWords = ["美味しい", "最高", "満足", "おすすめ", "また", "感動", "絶品", "良い", "好き"];
      const negWords = ["残念", "高い", "少な", "遅い", "冷たい", "まずい", "改善"];

      let sentiment = "neutral";
      const pos = posWords.filter(w => review.text.includes(w)).length;
      const neg = negWords.filter(w => review.text.includes(w)).length;
      if (pos > neg) sentiment = "positive";
      else if (neg > pos) sentiment = "negative";

      await pool.query(
        `INSERT INTO kuchikomi_reviews (shop_id, shop_name, review_text, category, sentiment, embedding, metadata)
         VALUES ($1, $2, $3, $4, $5, $6::vector, $7)
         ON CONFLICT DO NOTHING`,
        [review.shopId, review.shopName, review.text, "restaurant", sentiment, embeddingStr, JSON.stringify({source: "seed", sentiment})]
      );
    } catch (e) {
      console.error(`[seed] Error: ${(e as Error).message?.substring(0, 80)}`);
    }
  }
}

// 导出 seed 函数供 index.ts 使用
export { seedDatabase };
export async function main(): Promise<void> {
  await initializeDatabase();
  console.log("[app] 初期化完了");
}

// 直接実行された場合のみ main() を呼ぶ
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("index.ts") || process.argv[1].endsWith("index.js"));

if (isDirectRun) {
  main().catch((err: unknown) => {
    console.error("[app] 初期化エラー:", err);
    process.exit(1);
  });
}
