/**
 * ============================================
 * 口コミ評価スコアラー (Kuchikomi Scorer)
 * ============================================
 *
 * 役割:
 * - 口コミ分析結果の品質を自動評価する
 * - 正確性・一貫性・完全性をスコアリング
 * - 評価結果を Langfuse に記録
 *
 * 評価メトリクス:
 * - 感情一致度: 予測ラベルと人間ラベルの一致率
 * - スコア妥当性: 評価ポイントのスコアが妥当かどうか
 * - キーワード適合性: 抽出キーワードの関連性
 * - 要約品質: 要約の正確性と簡潔さ
 */

import { z } from "zod";

/**
 * 評価結果のスキーマ
 */
export const EvaluationResultSchema = z.object({
  metricName: z.string(),
  score: z.number().min(0).max(1),
  reason: z.string().optional(),
  details: z.record(z.unknown()).optional(),
});

export type EvaluationResult = z.infer<typeof EvaluationResultSchema>;

/**
 * 感情分析の評価
 */
export function evaluateSentimentAccuracy(
  predicted: string,
  expected: string,
): EvaluationResult {
  const score = predicted === expected ? 1.0 : 0.0;
  return {
    metricName: "sentiment_accuracy",
    score,
    reason: score === 1 ? "一致" : `予測: ${predicted}, 正解: ${expected}`,
  };
}

/**
 * 評価ポイントの妥当性評価
 */
export function evaluateRatingValidity(
  scores: { food: number; service: number; atmosphere: number; price: number; cleanliness: number },
  reviewText: string,
): EvaluationResult {
  // 簡易的な妥当性チェック: スコアが 0-5 の範囲内か
  const allValid = Object.values(scores).every((s) => s >= 0 && s <= 5);
  const avgScore = Object.values(scores).reduce((a, b) => a + b, 0) / 5;

  return {
    metricName: "rating_validity",
    score: allValid ? Math.min(avgScore / 5, 1) : 0.3,
    reason: allValid ? "全スコアが有効範囲内" : "スコアが範囲外",
    details: { scores, avgScore },
  };
}

/**
 * キーワード抽出の適合性評価
 */
export function evaluateKeywordRelevance(
  keywords: string[],
  reviewText: string,
): EvaluationResult {
  if (keywords.length === 0) {
    return { metricName: "keyword_relevance", score: 0, reason: "キーワードが空" };
  }

  // 簡易チェック: キーワードが口コミテキストに含まれるか
  const matchedKeywords = keywords.filter((kw) => reviewText.includes(kw));
  const score = matchedKeywords.length / keywords.length;

  return {
    metricName: "keyword_relevance",
    score,
    reason: `${matchedKeywords.length}/${keywords.length} のキーワードがテキストに含まれる`,
    details: { matchedKeywords, totalKeywords: keywords.length },
  };
}

/**
 * 総合評価の実行
 */
export async function runFullEvaluation(
  prediction: Record<string, unknown>,
  expected: Record<string, unknown>,
): Promise<{
  results: EvaluationResult[];
  overallScore: number;
}> {
  const results: EvaluationResult[] = [];

  // 感情一致度
  if (typeof prediction.sentiment === "string" && typeof expected.sentiment === "string") {
    results.push(evaluateSentimentAccuracy(prediction.sentiment, expected.sentiment));
  }

  // スコア妥当性
  if (typeof prediction.ratings === "object" && prediction.ratings !== null) {
    results.push(
      evaluateRatingValidity(
        prediction.ratings as { food: number; service: number; atmosphere: number; price: number; cleanliness: number },
        (expected.reviewText as string) ?? "",
      ),
    );
  }

  // キーワード適合性
  if (Array.isArray(prediction.keywords) && typeof expected.reviewText === "string") {
    results.push(evaluateKeywordRelevance(prediction.keywords as string[], expected.reviewText));
  }

  const overallScore =
    results.length > 0 ? results.reduce((sum, r) => sum + r.score, 0) / results.length : 0;

  return { results, overallScore };
}
