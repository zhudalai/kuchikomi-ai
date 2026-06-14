/**
 * ============================================
 * Promptfoo 評価実行サービス (Prompt Eval Service)
 * ============================================
 *
 * 役割:
 * - Promptfoo を使用したプロンプト評価の実行
 * - 複数プロンプトバージョンの自動比較
 * - 評価レポートの生成
 * - 結果の Langfuse への記録
 *
 * 評価フロー:
 * 1. 評価データセットの読み込み
 * 2. 各プロンプトバージョンで評価実行
 * 3. メトリクス（正確性・一貫性・コスト）の計算
 * 4. レポートの生成
 * 5. 結果の保存
 *
 * 使用技術:
 * - promptfoo (https://promptfoo.dev/)
 * - YAML ベースの評価設定
 */

import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

/**
 * 評価結果のスキーマ
 */
export const PromptEvalResultSchema = z.object({
  promptName: z.string(),
  promptVersion: z.string(),
  totalTests: z.number().int(),
  passedTests: z.number().int(),
  failedTests: z.number().int(),
  averageScore: z.number().min(0).max(1),
  averageLatencyMs: z.number(),
  averageCostPerRequest: z.number(),
  details: z.array(
    z.object({
      testCase: z.string(),
      passed: z.boolean(),
      score: z.number(),
      output: z.string().optional(),
      error: z.string().optional(),
    }),
  ),
});

export type PromptEvalResult = z.infer<typeof PromptEvalResultSchema>;

/**
 * 評価設定の読み込み
 *
 * YAML ファイルから評価設定を読み込む。
 *
 * @param configPath - 評価設定ファイルのパス
 * @returns 評価設定オブジェクト
 */
export async function loadEvalConfig(
  configPath: string,
): Promise<Record<string, unknown>> {
  // TODO: YAML ファイルの読み込み
  // TODO: 設定のバリデーション
  throw new Error("TODO: 実装");
}

/**
 * 評価を実行する
 *
 * Promptfoo CLI を使用して評価を実行する。
 *
 * @param configPath - 評価設定ファイルのパス
 * @returns 評価結果
 */
export async function runEvaluation(
  configPath: string,
): Promise<PromptEvalResult[]> {
  // TODO: promptfoo eval の実行
  // TODO: 結果のパース
  // TODO: PromptEvalResultSchema でのバリデーション
  // TODO: Langfuse への結果記録

  console.log(`[prompt-eval] 評価開始: ${configPath}`);

  throw new Error("TODO: 実装");
}

/**
 * プロンプトの A/B テストを実行する
 *
 * 2 つのプロンプトバージョンを比較し、
 * 統計的に有意な差があるかを判定する。
 *
 * @param configPath - A/B テスト設定ファイルのパス
 * @returns 比較結果
 */
export async function runABTest(
  configPath: string,
): Promise<{
  winner: string;
  confidence: number;
  results: PromptEvalResult[];
}> {
  // TODO: A/B テストの実行
  // TODO: 統計的有意性の計算
  // TODO: 勝者の判定

  throw new Error("TODO: 実装");
}

/**
 * 評価レポートを生成する
 *
 * 評価結果を Markdown 形式のレポートに変換する。
 *
 * @param results - 評価結果の配列
 * @returns Markdown レポート
 */
export function generateReport(results: PromptEvalResult[]): string {
  // TODO: Markdown レポートの生成
  // TODO: スコアのテーブル出力
  // TODO: チャートデータの生成

  throw new Error("TODO: 実装");
}
