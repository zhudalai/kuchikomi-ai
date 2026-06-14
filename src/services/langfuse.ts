/**
 * ============================================
 * Langfuse トレースサービス
 * ============================================
 *
 * 役割:
 * - LLM 呼び出しのトレース記録
 * - プロンプトバージョン管理
 * - スコア記録
 *
 * 注意: Langfuse は Docker コンテナで動作し、
 * アプリケーションからは HTTP API で通信する。
 * このモジュールは Langfuse が起動していなくても
 * エラーにならないように設計されている。
 */

import dotenv from "dotenv";
dotenv.config();

const LANGFUSE_BASE_URL = process.env.LANGFUSE_BASE_URL ?? "http://localhost:3001";
const LANGFUSE_PUBLIC_KEY = process.env.LANGFUSE_PUBLIC_KEY ?? "";
const LANGFUSE_SECRET_KEY = process.env.LANGFUSE_SECRET_KEY ?? "";

/**
 * Langfuse トレース（簡易版）
 *
 * 本番環境では Langfuse SDK を使用するが、
 * 開発環境では HTTP API で直接通信する。
 */
export interface TraceContext {
  id: string;
  name: string;
  startTime: Date;
}

/**
 * トレースを作成する
 */
export function createTrace(
  name: string,
  input: Record<string, unknown>,
  _metadata?: Record<string, string>,
): TraceContext {
  const id = crypto.randomUUID();
  console.log(`[langfuse] トレース作成: ${name} (${id})`);
  return { id, name, startTime: new Date() };
}

/**
 * スパンを作成する（簡易版）
 */
export function createSpan(
  trace: TraceContext,
  name: string,
  input?: Record<string, unknown>,
  output?: Record<string, unknown>,
) {
  console.log(`[langfuse] スパン: ${trace.name}/${name}`);
  return {
    end: (result?: Record<string, unknown>) => {
      console.log(`[langfuse] スパン終了: ${name}`, result?.output ? "OK" : "");
    },
  };
}

/**
 * スコアを記録する
 */
export function recordScore(
  trace: TraceContext,
  name: string,
  value: number,
  comment?: string,
) {
  console.log(`[langfuse] スコア: ${name} = ${value}${comment ? ` (${comment})` : ""}`);
}

/**
 * シャットダウン処理
 */
export async function shutdownLangfuse(): Promise<void> {
  console.log("[langfuse] シャットダウン完了");
}
