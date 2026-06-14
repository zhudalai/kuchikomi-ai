/**
 * ============================================
 * Hono API ルーター (API Router)
 * ============================================
 *
 * 役割:
 * - RESTful API エンドポイントの定義
 * - リクエスト/レスポンスのバリデーション
 * - エラーハンドリング
 * - Langfuse トレースとの統合
 *
 * エンドポイント:
 * - POST /api/analyze      — 口コミ分析
 * - POST /api/qa           — 口コミ Q&A
 * - GET  /api/reviews      — 口コミ一覧
 * - POST /api/ingest       — データ投入
 * - GET  /api/health       — ヘルスチェック
 */

import { Hono } from "hono";
import { z } from "zod";
import { runKuchikomiAnalysis } from "../mastra/workflows/kuchikomi-analysis-workflow.js";
import { answerQuestion } from "../mastra/agents/kuchikomi-qa-agent.js";
import { pool } from "../mastra/index.js";

/**
 * Hono アプリケーションインスタンス
 */
export const api = new Hono();

// ============================================
// スキーマ定義
// ============================================

const AnalyzeRequestSchema = z.object({
  reviewText: z.string().min(1, "口コミテキストは必須です"),
  shopId: z.string(),
  shopName: z.string().optional(),
  category: z
    .enum(["restaurant", "cafe", "bar", "hotel", "other"])
    .default("restaurant"),
});

const QARequestSchema = z.object({
  question: z.string().trim().min(1, "質問は必須です"),
  shopId: z.string().trim().min(1, "店舗IDは必須です"),
  topK: z.number().int().min(1).max(20).default(5),
});

const IngestRequestSchema = z.object({
  reviews: z.array(
    z.object({
      shopId: z.string(),
      shopName: z.string(),
      reviewText: z.string().min(1),
      category: z.string().default("restaurant"),
    }),
  ),
});

// ============================================
// ヘルスチェック
// ============================================

api.get("/health", (c) => {
  return c.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    service: "mov-kuchikomi-ai",
    version: "0.1.0",
  });
});

// ============================================
// 口コミ分析
// ============================================

api.post("/analyze", async (c) => {
  try {
    const body = await c.req.json();
    const input = AnalyzeRequestSchema.parse(body);
    const result = await runKuchikomiAnalysis(input);
    return c.json({ success: true, data: result });
  } catch (err) {
    console.error("[api] analyze エラー:", err);
    return c.json(
      { success: false, error: err instanceof Error ? err.message : String(err) },
      400,
    );
  }
});

// ============================================
// 口コミ Q&A
// ============================================

api.post("/qa", async (c) => {
  try {
    const body = await c.req.json();
    const input = QARequestSchema.parse(body);
    const result = await answerQuestion(input.question, input.shopId, input.topK);
    return c.json({ success: true, data: result });
  } catch (err) {
    console.error("[api] qa エラー:", err);
    return c.json(
      { success: false, error: err instanceof Error ? err.message : String(err) },
      400,
    );
  }
});

// ============================================
// 口コミ一覧
// ============================================

api.get("/reviews", async (c) => {
  try {
    const shopId = c.req.query("shopId");
    const limit = Number(c.req.query("limit") ?? "20");
    const offset = Number(c.req.query("offset") ?? "0");

    let sql = "SELECT * FROM kuchikomi_reviews";
    const params: unknown[] = [];
    let paramIdx = 1;

    if (shopId) {
      sql += ` WHERE shop_id = $${paramIdx}`;
      params.push(shopId);
      paramIdx++;
    }

    sql += ` ORDER BY created_at DESC LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`;
    params.push(limit, offset);

    const result = await pool.query(sql, params);
    return c.json({ success: true, data: result.rows as Record<string, unknown>[] });
  } catch (err) {
    console.error("[api] reviews エラー:", err);
    return c.json(
      { success: false, error: err instanceof Error ? err.message : String(err) },
      500,
    );
  }
});

// ============================================
// データ投入
// ============================================

api.post("/ingest", async (c) => {
  try {
    const body = await c.req.json() as Record<string, unknown>;
    const input = IngestRequestSchema.parse(body);

    const results = await Promise.all(
      input.reviews.map((review) =>
        runKuchikomiAnalysis({
          reviewText: review.reviewText,
          shopId: review.shopId,
          shopName: review.shopName,
          category: review.category as "restaurant" | "cafe" | "bar" | "hotel" | "other",
        }),
      ),
    );

    return c.json({
      success: true,
      ingested: results.length,
      data: results,
    });
  } catch (err) {
    console.error("[api] ingest エラー:", err);
    return c.json(
      { success: false, error: err instanceof Error ? err.message : String(err) },
      400,
    );
  }
});
