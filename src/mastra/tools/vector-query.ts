/**
 * ============================================
 * ベクトル検索ツール (Vector Query Tool)
 * ============================================
 *
 * 役割:
 * - pgvector を使用した類似口コミ検索
 * - RAG パイプラインの検索コンポーネント
 * - エンベディングベースのセマンティック検索
 * - メタデータフィルタリング対応
 *
 * 使用技術:
 * - pgvector 拡張（cosine similarity）
 * - OpenRouter 経由でエンベディング生成（text-embedding-3-small）
 * - JSONB メタデータフィルタ
 *
 * 入力: クエリテキスト + フィルタ条件
 * 出力: 類似口コミのリスト（類似度スコア付き）
 */

import { z } from "zod";
import { pool } from "../index.js";
import { generateEmbedding } from "../../services/llm-router.js";

/**
 * 検索結果のスキーマ
 */
export const VectorSearchResultSchema = z.object({
  reviewId: z.string(),
  reviewText: z.string(),
  shopId: z.string(),
  shopName: z.string().optional(),
  similarity: z.number().min(0).max(1),
  metadata: z.record(z.string()).optional(),
});

export type VectorSearchResult = z.infer<typeof VectorSearchResultSchema>;

/**
 * 検索クエリのスキーマ
 */
export const VectorQueryInputSchema = z.object({
  query: z.string().min(1, "検索クエリは必須です"),
  shopId: z.string().optional(),
  topK: z.number().int().min(1).max(50).default(5),
  similarityThreshold: z.number().min(0).max(1).default(0),
  metadataFilter: z.record(z.string()).optional(),
});

export type VectorQueryInput = z.infer<typeof VectorQueryInputSchema>;

/**
 * 類似口コミを検索する
 *
 * pgvector を使用して、クエリテキストに最も類似する
 * 口コミを検索する。
 *
 * 検索フロー:
 * 1. クエリテキストをエンベディング（1536次元）
 * 2. pgvector でコサイン類似度検索
 * 3. フィルタ条件の適用
 * 4. topK 件の結果を返す
 *
 * @param query - 検索クエリ
 * @param options - 検索オプション
 * @returns 類似口コミのリスト
 */
export async function searchSimilarReviews(
  query: string,
  options?: {
    shopId?: string;
    topK?: number;
    similarityThreshold?: number;
    metadataFilter?: Record<string, string>;
  },
): Promise<VectorSearchResult[]> {
  const topK = options?.topK ?? 5;
  const threshold = options?.similarityThreshold ?? 0.5;

  // Step 1: クエリのエンベディング生成
  const embedding = await generateEmbedding(query);
  const embeddingStr = `[${embedding.join(",")}]`;

  // Step 2: pgvector でコサイン類似度検索
  let sql = `
    SELECT
      id,
      review_text,
      shop_id,
      shop_name,
      1 - (embedding <=> $1::vector) AS similarity,
      metadata
    FROM kuchikomi_reviews
    WHERE embedding IS NOT NULL
  `;
  const params: unknown[] = [embeddingStr];
  let paramIdx = 2;

  // shopId フィルタ（trim + 空文字除外）
  const normalizedShopId = options?.shopId?.trim();
  if (normalizedShopId) {
    sql += ` AND shop_id = $${paramIdx}`;
    params.push(normalizedShopId);
    paramIdx++;
  }

  // 類似度閾値
  sql += ` AND 1 - (embedding <=> $1::vector) >= $${paramIdx}`;
  params.push(threshold);
  paramIdx++;

  // ソートと制限
  sql += ` ORDER BY embedding <=> $1::vector LIMIT $${paramIdx}`;
  params.push(topK);

  const result = await pool.query(sql, params);

  return result.rows.map((row: Record<string, unknown>) => ({
    reviewId: row.id as string,
    reviewText: row.review_text as string,
    shopId: row.shop_id as string,
    shopName: row.shop_name as string | undefined,
    similarity: row.similarity as number,
    metadata: (row.metadata as Record<string, string>) ?? undefined,
  }));
}
