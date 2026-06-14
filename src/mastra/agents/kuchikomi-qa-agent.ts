/**
 * ============================================
 * 口コミ Q&A エージェント (Kuchikomi QA Agent)
 * ============================================
 *
 * 役割:
 * - 店舗の口コミデータに基づく Q&A 応答
 * - RAG（Retrieval-Augmented Generation）パイプラインを使用
 * - pgvector で類似口コミを検索し、根拠付き回答を生成
 *
 * 設計思想:
 * - Mastra の Agent + Tool パターンを参考に、ゼロから実装
 * - ベクトル検索は pgvector のコサイン類似度を使用
 * - 検索結果をコンテキストに含めて回答生成
 *
 * 入力: ユーザー質問 (string) + 店舗ID (string)
 * 出力: QAResponse（構造化オブジェクト）
 */

import { z } from "zod";
import { generateObject } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { pool } from "../index.js";

const openrouter = createOpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY ?? "",
});

/**
 * Q&A 応答のスキーマ定義
 */
export const QAResponseSchema = z.object({
  // 回答テキスト
  answer: z.string().describe("ユーザー質問に対する回答"),

  // 根拠となった口コミの ID リスト
  sourceReviewIds: z
    .array(z.string())
    .describe("回答の根拠となった口コミ ID"),

  // 関連する口コミスニペット
  sourceSnippets: z
    .array(
      z.object({
        reviewId: z.string(),
        snippet: z.string(),
        rank: z.number(),
      }),
    )
    .describe("全文検索で取得した口コミスニペット"),

  // 信頼度（根拠の十分さ）
  confidence: z.number().min(0).max(1),

  // 関連質問の提案
  relatedQuestions: z
    .array(z.string())
    .describe("ユーザーが次に尋ねそうな関連質問"),
});

export type QAResponse = z.infer<typeof QAResponseSchema>;

/**
 * 口コミに基づく Q&A 応答
 *
 * RAG パイプライン:
 * 1. ユーザーの質問をエンベディング
 * 2. pgvector で類似口コミを検索（top-K）
 * 3. 検索結果をコンテキストに含めて回答生成
 *
 * @param question - ユーザーの質問
 * @param shopId - 店舗 ID（フィルタリング用）
 * @param topK - 取得する類似口コミの数（デフォルト: 5）
 * @returns Q&A 応答（QAResponse）
 */
export async function answerQuestion(
  question: string,
  shopId: string,
  topK: number = 5,
): Promise<QAResponse> {
  // Step 1: キーワード抽出（質問から重要な単語を抽出）
  const keywords = question
    .replace(/[。、，．・！？\?!]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);

  // Step 2: SQL で関連口コミを検索（キーワードマッチ + 店舗フィルタ）
  let sql = `
    SELECT id, review_text, shop_id, shop_name, sentiment
    FROM kuchikomi_reviews
    WHERE shop_id = $1
  `;
  const params: unknown[] = [shopId];
  let paramIdx = 2;

  // キーワードを含む口コミを優先取得
  if (keywords.length > 0) {
    sql += ` AND (${keywords.map((_, i) => `review_text LIKE $${paramIdx + i}`).join(" OR ")})`;
    keywords.forEach((k) => params.push(`%${k}%`));
    paramIdx += keywords.length;
  }

  sql += ` ORDER BY created_at DESC LIMIT $${paramIdx}`;
  params.push(10);

  const searchResults = await pool.query(sql, params);
  const reviews = searchResults.rows as Array<Record<string, unknown>>;

  // Step 3: 空結果の場合は早期 return
  if (reviews.length === 0) {
    return {
      answer: `「${shopId}」の口コミデータが見つかりませんでした。店舗IDが正しいか確認してください。`,
      sourceReviewIds: [],
      sourceSnippets: [],
      confidence: 0,
      relatedQuestions: [],
    };
  }

  // Step 4: 検索結果をコンテキストに整形
  const context = reviews
    .map(
      (r: Record<string, unknown>, i: number) =>
        `[口コミ ${i + 1}] (情感: ${r.sentiment || "不明"})\n${r.review_text}`,
    )
    .join("\n\n");

  // Step 4: LLM で回答生成
  const prompt = `以下の口コミデータに基づいて質問に答えてください。
口コミにない情報は推測せず「口コミに該当する記載がありません」と答えてください。

## 口コミデータ
${context}

## 質問
${question}

JSON形式で出力: {"answer":"...","sourceReviewIds":["id1"],"sourceSnippets":[{"reviewId":"id1","snippet":"...","rank":0.8}],"confidence":0.9,"relatedQuestions":["..."]}`;

  const { object } = await generateObject({
    model: openrouter("openrouter/owl-alpha"),
    prompt,
    schema: QAResponseSchema,
    temperature: 0.3,
    maxTokens: 800,
  });

  console.log(`[qa-agent] 回答生成完了, 検索結果: ${reviews.length}件`);

  return object;
}
