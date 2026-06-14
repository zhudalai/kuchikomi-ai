/**
 * ============================================
 * 口コミ分析ワークフロー (Kuchikomi Analysis Workflow)
 * ============================================
 *
 * 役割:
 * - 5-Step パイプラインで口コミを分析・蓄積する
 * - 全工程を Langfuse でトレース可能
 * - エラー時のリトライ・フォールバック対応
 *
 * 設計思想:
 * - Mastra の Workflow パターン（グラフベースのステップ実行）を参考に、
 *   ゼロから TypeScript で実装
 * - 各ステップは独立してテスト可能
 * - ステップ間のデータフローを Zod スキーマで型安全に管理
 *
 * ワークフロー構成:
 *   Step 1: テキスト前処理（クリーニング・正規化）
 *   Step 2: 感情分析（Analysis Agent）
 *   Step 3: エンベディング生成 + DB 保存
 *   Step 4: 分析レポート生成
 *   Step 5: Langfuse トレース記録
 *
 * 入力: 口コミテキスト + メタデータ
 * 出力: 分析レポート（構造化データ）
 */

import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { pool } from "../index.js";
import { analyzeReview } from "../agents/analysis-agent.js";
import { generateEmbedding } from "../../services/llm-router.js";
import { createTrace, createSpan, recordScore } from "../../services/langfuse.js";
import type { TraceContext } from "../../services/langfuse.js";

/**
 * ワークフロー入力スキーマ
 */
export const KuchikomiAnalysisInputSchema = z.object({
  reviewText: z.string().min(1, "口コミテキストは必須です"),
  shopId: z.string(),
  shopName: z.string().optional(),
  reviewerName: z.string().optional(),
  reviewDate: z.string().datetime().optional(),
  category: z
    .enum(["restaurant", "cafe", "bar", "hotel", "other"])
    .default("restaurant"),
});

export type KuchikomiAnalysisInput = z.infer<
  typeof KuchikomiAnalysisInputSchema
>;

/**
 * ワークフロー出力スキーマ
 */
export const KuchikomiAnalysisOutputSchema = z.object({
  reviewId: z.string().uuid(),
  sentiment: z.enum(["positive", "negative", "neutral", "mixed"]),
  sentimentScore: z.number().min(-1).max(1),
  ratings: z.object({
    food: z.number().min(0).max(5),
    service: z.number().min(0).max(5),
    atmosphere: z.number().min(0).max(5),
    price: z.number().min(0).max(5),
    cleanliness: z.number().min(0).max(5),
  }),
  keywords: z.array(z.string()),
  summary: z.string(),
  replySuggestion: z.string(),
  processingTimeMs: z.number(),
  modelUsed: z.string(),
});

export type KuchikomiAnalysisOutput = z.infer<
  typeof KuchikomiAnalysisOutputSchema
>;

/**
 * Step 1: テキスト前処理
 *
 * 口コミテキストのクリーニング・正規化を行う。
 */
export function preprocessText(text: string): string {
  return text
    .replace(/<[^>]*>/g, "") // HTML タグ除去
    .replace(/\s+/g, " ") // 連続する空白を単一スペースに
    .trim();
}

/**
 * Step 2: 感情分析
 *
 * Analysis Agent を使用して感情分析を実行する。
 */
async function stepAnalyzeSentiment(
  text: string,
): Promise<{
  sentiment: "positive" | "negative" | "neutral" | "mixed";
  sentimentScore: number;
  ratings: { food: number; service: number; atmosphere: number; price: number; cleanliness: number };
  keywords: string[];
  summary: string;
  confidence: number;
}> {
  const result = await analyzeReview(text);
  return {
    sentiment: result.sentiment,
    sentimentScore: result.sentimentScore,
    ratings: result.ratings,
    keywords: result.keywords,
    summary: result.summary,
    confidence: result.confidence,
  };
}

/**
 * Step 3: エンベディング生成 + DB 保存
 *
 * 口コミテキストのエンベディングを生成し、
 * PostgreSQL + pgvector に保存する。
 */
async function stepSaveToDatabase(
  reviewId: string,
  text: string,
  shopId: string,
  shopName: string | undefined,
  category: string,
  analysisResult: Record<string, unknown>,
): Promise<void> {
  // エンベディング生成
  const embedding = await generateEmbedding(text);

  // pgvector 用の配列文字列に変換
  const embeddingStr = `[${embedding.join(",")}]`;

  await pool.query(
    `INSERT INTO kuchikomi_reviews (
      id, shop_id, shop_name, review_text, category,
      sentiment, sentiment_score, ratings, keywords, summary,
      reply_suggestion, embedding, metadata
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::vector, $13)`,
    [
      reviewId,
      shopId,
      shopName ?? null,
      text,
      category,
      analysisResult.sentiment,
      analysisResult.sentimentScore,
      JSON.stringify(analysisResult.ratings),
      analysisResult.keywords,
      analysisResult.summary,
      (analysisResult as Record<string, unknown>).replySuggestion ?? null,
      embeddingStr,
      JSON.stringify({ confidence: analysisResult.confidence }),
    ],
  );
}

/**
 * Step 4: 返信文案の生成
 *
 * 分析結果に基づいて、店舗側の返信文案を提案する。
 */
export function generateReplySuggestion(
  sentiment: string,
  summary: string,
  keywords: string[],
): string {
  if (sentiment === "positive") {
    return `ありがとうございます！${keywords.slice(0, 3).join("・")}について嬉しい評価をいただき、スタッフ一同励みになります。またのご来店をお待ちしております。`;
  } else if (sentiment === "negative") {
    return `貴重なご意見ありがとうございます。${summary}について、今後の改善に努めてまいります。またの機会に改善した姿をお見せできれば幸いです。`;
  } else {
    return `ご来店ありがとうございます。${keywords.slice(0, 2).join("・")}についてのご意見を参考に、より良い店舗づくりに努めてまいります。`;
  }
}

/**
 * 口コミ分析ワークフロー — メイン実行関数
 *
 * 5-Step パイプライン全体を実行する。
 *
 * @param input - ワークフロー入力
 * @returns 分析結果
 */
export async function runKuchikomiAnalysis(
  input: KuchikomiAnalysisInput,
): Promise<KuchikomiAnalysisOutput> {
  const startTime = Date.now();
  const reviewId = uuidv4();

  // Langfuse トレース開始
  const trace = createTrace("kuchikomi-analysis", {
    reviewId: reviewId,
    shopId: input.shopId,
  });

  try {
    // Step 1: 前処理
    const span1 = createSpan(trace, "step-1-preprocess", { text: input.reviewText });
    const cleanedText = preprocessText(input.reviewText);
    span1.end({ output: { cleanedText } });

    // Step 2: 感情分析
    const span2 = createSpan(trace, "step-2-sentiment", { text: cleanedText });
    const analysisResult = await stepAnalyzeSentiment(cleanedText);
    span2.end({ output: { sentiment: analysisResult.sentiment, score: analysisResult.sentimentScore } });

    // Step 3: エンベディング生成 + DB 保存
    const span3 = createSpan(trace, "step-3-save", { reviewId });
    await stepSaveToDatabase(
      reviewId,
      cleanedText,
      input.shopId,
      input.shopName,
      input.category,
      analysisResult as unknown as Record<string, unknown>,
    );
    span3.end({ output: { saved: true } });

    // Step 4: 返信文案生成
    const span4 = createSpan(trace, "step-4-reply");
    const replySuggestion = generateReplySuggestion(
      analysisResult.sentiment,
      analysisResult.summary,
      analysisResult.keywords,
    );
    span4.end({ output: { replySuggestion } });

    // 出力の組み立て
    const output: KuchikomiAnalysisOutput = {
      reviewId,
      sentiment: analysisResult.sentiment,
      sentimentScore: analysisResult.sentimentScore,
      ratings: analysisResult.ratings,
      keywords: analysisResult.keywords,
      summary: analysisResult.summary,
      replySuggestion,
      processingTimeMs: Date.now() - startTime,
      modelUsed: "openrouter/owl-alpha",
    };

    // Langfuse スコア記録
    recordScore(trace, "sentiment_confidence", analysisResult.confidence);
    recordScore(trace, "processing_time_ms", Math.min(output.processingTimeMs / 10000, 1));

    console.log(`[workflow] 分析完了: reviewId=${reviewId}, sentiment=${output.sentiment}, time=${output.processingTimeMs}ms`);

    return output;
  } catch (err) {
    throw err;
  }
}
