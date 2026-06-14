/**
 * ============================================
 * 口コミ分析エージェント (Analysis Agent)
 * ============================================
 *
 * 役割:
 * - 日本語の口コミテキストを感情分析する
 * - ポジティブ・ネガティブ・ニュートラルを判定
 * - 評価ポイント（料理・サービス・雰囲気・価格・清潔さ）を抽出
 * - 分析結果を構造化データとして返す
 *
 * 設計思想:
 * - Mastra の Agent パターンを参考に、ゼロから実装
 * - LLM 呼び出しは OpenRouter 経由（複数モデル対応）
 * - 構造化出力は Zod スキーマでバリデーション
 *
 * 入力: 口コミテキスト (string)
 * 出力: AnalysisResult (構造化オブジェクト)
 */

import { z } from "zod";
import { generateStructured } from "../../services/llm-router.js";

/**
 * 分析結果のスキーマ定義
 */
export const AnalysisResultSchema = z.object({
  // 全体感情: positive | negative | neutral | mixed
  sentiment: z.enum(["positive", "negative", "neutral", "mixed"]),

  // 感情スコア: -1.0 (超ネガティブ) ~ 1.0 (超ポジティブ)
  sentimentScore: z.number().min(-1).max(1),

  // 各評価ポイントのスコア (0 ~ 5)
  ratings: z.object({
    food: z.number().min(0).max(5).describe("料理の評価"),
    service: z.number().min(0).max(5).describe("サービスの評価"),
    atmosphere: z.number().min(0).max(5).describe("雰囲気の評価"),
    price: z.number().min(0).max(5).describe("価格の評価"),
    cleanliness: z.number().min(0).max(5).describe("清潔さの評価"),
  }),

  // キーワード抽出（日本語）
  keywords: z.array(z.string()).describe("口コミから抽出されたキーワード"),

  // 改善提案
  improvementSuggestions: z
    .array(z.string())
    .describe("ネガティブポイントに基づく改善提案"),

  // 要約（100文字以内）
  summary: z.string().describe("口コミの要約"),

  // 信頼度 (0 ~ 1)
  confidence: z.number().min(0).max(1),
});

export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

/**
 * 口コミを分析する
 *
 * LLM を使用して口コミテキストを構造化分析する。
 * フォールバックチェインにより、メイン失敗時に別モデルで再試行。
 *
 * @param reviewText - 分析対象の口コミテキスト
 * @returns 分析結果（AnalysisResult）
 */
export async function analyzeReview(
  reviewText: string,
): Promise<AnalysisResult> {
  const prompt = `
あなたは日本語の口コミ分析エキスパートです。
提供された口コミテキストを分析し、構造化データを出力してください。

口コミ: "${reviewText}"

以下の項目を分析してください：
1. 全体感情（positive / negative / neutral / mixed）
2. 感情スコア（-1.0 ~ 1.0）
3. 各評価ポイント（料理・サービス・雰囲気・価格・清潔さ、各 0-5 点）
4. キーワード抽出（日本語、最大10個）
5. 改善提案（ネガティブポイントがある場合、最大3つ）
6. 要約（100文字以内）
7. 信頼度（0 ~ 1）

必ず以下の JSON 形式で出力してください：
{"sentiment":"positive","sentimentScore":0.8,"ratings":{"food":5,"service":4,"atmosphere":4,"price":3,"cleanliness":4},"keywords":["ラーメン","美味しい","チャーシュー"],"improvementSuggestions":["価格をもう少し下げると良い"],"summary":"ラーメンが美味しく、スタッフの対応も丁寧だった。","confidence":0.9}
`;

  const result = await generateStructured(prompt, AnalysisResultSchema, {
    temperature: 0.2,
    maxTokens: 1024,
  });

  console.log(`[analysis-agent] 分析完了: ${result.modelUsed}`);

  return result.object;
}
