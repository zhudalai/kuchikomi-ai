/**
 * ============================================
 * Rails 連携 API モック (Legacy API / 完全実装)
 * ============================================
 *
 * 役割:
 * - 既存 Rails アプリケーションとの連携用 API
 * - レガシーエンドポイントの互換性維持
 * - データフォーマットの変換
 *
 * 背景:
 * mov 株式会社の既存システムは Ruby on Rails で構築されている。
 * 新規の AI サービス（本プロジェクト）は TypeScript/Node.js で構築されるが、
 * 既存の Rails アプリからの API 呼び出しをそのままサポートする必要がある。
 *
 * エンドポイント:
 * - POST /api/v1/kuchikomi/analyze   — 口コミ分析（Rails 互換）
 * - GET  /api/v1/kuchikomi/stats     — 店舗別統計（Rails 互換）
 * - POST /api/v1/kuchikomi/batch     — バッチ分析（Rails 互換）
 */

import { Hono } from "hono";
import { z } from "zod";
import { runKuchikomiAnalysis } from "../mastra/workflows/kuchikomi-analysis-workflow.js";
import { pool } from "../mastra/index.js";

/**
 * Rails 互換 API インスタンス
 *
 * プレフィックス: /api/v1/kuchikomi
 */
export const legacyApi = new Hono();

// ============================================
// Rails 互換スキーマ
// ============================================

/**
 * Rails 形式の口コミ分析リクエスト
 *
 * Rails のコントローラーと互換性のあるフォーマット。
 * snake_case のキーを使用。
 */
const RailsAnalyzeRequestSchema = z.object({
  shop_id: z.string(),
  kuchikomi_text: z.string().min(1, "口コミテキストは必須です"),
  kuchikomi_date: z.string().optional(),
  source: z.string().default("rails"),
});

/**
 * Rails 形式の分析レスポンス
 */
const RailsAnalyzeResponseSchema = z.object({
  status: z.string(),
  data: z.object({
    sentiment: z.string(),
    sentiment_score: z.number(),
    food_rating: z.number(),
    service_rating: z.number(),
    atmosphere_rating: z.number(),
    price_rating: z.number(),
    cleanliness_rating: z.number(),
    keywords: z.array(z.string()),
    summary: z.string(),
    created_at: z.string(),
  }),
  meta: z.object({
    request_id: z.string(),
    model_used: z.string(),
    processing_time_ms: z.number(),
  }),
});

type RailsAnalyzeResponse = z.infer<typeof RailsAnalyzeResponseSchema>;

/**
 * 店舗別統計レスポンス
 */
const RailsStatsResponseSchema = z.object({
  status: z.string(),
  data: z.object({
    shop_id: z.string(),
    total_reviews: z.number(),
    average_sentiment: z.number(),
    average_ratings: z.object({
      food: z.number(),
      service: z.number(),
      atmosphere: z.number(),
      price: z.number(),
      cleanliness: z.number(),
    }),
    sentiment_distribution: z.object({
      positive: z.number(),
      negative: z.number(),
      neutral: z.number(),
      mixed: z.number(),
    }),
    top_keywords: z.array(
      z.object({
        keyword: z.string(),
        count: z.number(),
      }),
    ),
  }),
});

type RailsStatsResponse = z.infer<typeof RailsStatsResponseSchema>;

// ============================================
// エンドポイント定義
// ============================================

/**
 * 口コミ分析（Rails 互換）
 *
 * POST /api/v1/kuchikomi/analyze
 *
 * Rails の KuchikomiController#create_analysis と互換。
 * リクエスト/レスポンスは snake_case。
 */
legacyApi.post("/analyze", async (c) => {
  const body = await c.req.json();
  const input = RailsAnalyzeRequestSchema.parse(body);

  // 调用真实分析 Workflow
  const result = await runKuchikomiAnalysis({
    reviewText: input.kuchikomi_text,
    shopId: input.shop_id,
    category: "restaurant",
  });

  // 转换为 Rails 兼容格式（snake_case）
  const response = {
    status: "success",
    data: {
      sentiment: result.sentiment,
      sentiment_score: result.sentimentScore,
      food_rating: result.ratings.food,
      service_rating: result.ratings.service,
      atmosphere_rating: result.ratings.atmosphere,
      price_rating: result.ratings.price,
      cleanliness_rating: result.ratings.cleanliness,
      keywords: result.keywords,
      summary: result.summary,
      created_at: new Date().toISOString(),
    },
    meta: {
      request_id: result.reviewId,
      model_used: result.modelUsed,
      processing_time_ms: result.processingTimeMs,
    },
  };

  return c.json(response);
});

/**
 * 店舗別統計（Rails 互換）
 *
 * GET /api/v1/kuchikomi/stats?shop_id=xxx
 *
 * Rails の KuchikomiController#stats と互換。
 */
legacyApi.get("/stats", async (c) => {
  const shopId = c.req.query("shop_id");

  if (!shopId) {
    return c.json(
      {
        status: "error",
        error: "shop_id パラメータは必須です",
      },
      400,
    );
  }

  try {
    const statsResult = await pool.query(
      `SELECT
        COUNT(*) as total_reviews,
        AVG(sentiment_score) as average_sentiment,
        AVG((ratings->>'food')::float) as avg_food,
        AVG((ratings->>'service')::float) as avg_service,
        AVG((ratings->>'atmosphere')::float) as avg_atmosphere,
        AVG((ratings->>'price')::float) as avg_price,
        AVG((ratings->>'cleanliness')::float) as avg_cleanliness,
        COUNT(*) FILTER (WHERE sentiment = 'positive') as positive_count,
        COUNT(*) FILTER (WHERE sentiment = 'negative') as negative_count,
        COUNT(*) FILTER (WHERE sentiment = 'neutral') as neutral_count,
        COUNT(*) FILTER (WHERE sentiment = 'mixed') as mixed_count
       FROM kuchikomi_reviews WHERE shop_id = $1`,
      [shopId]
    );

    const s = statsResult.rows[0];

    return c.json({
      success: true,
      status: "success",
      data: {
        shop_id: shopId,
        total_reviews: parseInt(s.total_reviews) || 0,
        average_sentiment: parseFloat(s.average_sentiment) || 0,
        average_ratings: {
          food: parseFloat(s.avg_food) || 0,
          service: parseFloat(s.avg_service) || 0,
          atmosphere: parseFloat(s.avg_atmosphere) || 0,
          price: parseFloat(s.avg_price) || 0,
          cleanliness: parseFloat(s.avg_cleanliness) || 0,
        },
        sentiment_distribution: {
          positive: parseInt(s.positive_count) || 0,
          negative: parseInt(s.negative_count) || 0,
          neutral: parseInt(s.neutral_count) || 0,
          mixed: parseInt(s.mixed_count) || 0,
        },
        top_keywords: [],
      },
    });
  } catch (err) {
    return c.json(
      { success: false, status: "error", error: String(err) },
      500
    );
  }
});

/**
 * バッチ分析（Rails 互換）
 *
 * POST /api/v1/kuchikomi/batch
 *
 * 複数の口コミを一括分析する。
 * Rails からのバッチ処理用。
 */
legacyApi.post("/batch", async (c) => {
  const body = await c.req.json();
  const reviews = body.reviews ?? [];

  if (!Array.isArray(reviews) || reviews.length === 0) {
    return railsErrorResponse(c as unknown as { json: (body: unknown, status?: number) => Response }, 400, "reviews 配列は必須です");
  }

  // 批量分析（并行执行）
  const results = await Promise.allSettled(
    reviews.map((review: Record<string, string>) =>
      runKuchikomiAnalysis({
        reviewText: review.kuchikomi_text ?? review.review_text ?? "",
        shopId: review.shop_id ?? "",
        category: (review.category as "restaurant" | "cafe" | "bar" | "hotel" | "other") ?? "restaurant",
      })
    )
  );

  const successCount = results.filter(r => r.status === "fulfilled").length;
  const failCount = results.filter(r => r.status === "rejected").length;

  const response = c.json({
    status: "completed",
    message: `バッチ分析完了: ${successCount} 件成功, ${failCount} 件失敗`,
    total: reviews.length,
    success: successCount,
    failed: failCount,
  });
  return response;
});

/**
 * バッチ分析状況確認
 *
 * GET /api/v1/kuchikomi/batch/:job_id
 */
legacyApi.get("/batch/:job_id", async (c) => {
  // 批量分析是同步返回的，这里返回一个占位响应
  return c.json({
    status: "success",
    data: {
      message: "バッチ分析は同期実行されます。POST /api/v1/kuchikomi/batch のレスポンスを確認してください。",
    },
  });
});

/**
 * Rails エラーレスポンスのフォーマット
 *
 * Rails のエラーレスポンス形式と互換性を保つ。
 */
function railsErrorResponse(
  c: { json: (body: unknown, status?: number) => Response },
  statusCode: number,
  message: string,
  details?: string[],
): Response {
  return c.json(
    {
      status: "error",
      error: {
        code: statusCode,
        message,
        details: details ?? [],
      },
    },
    statusCode as 400 | 404 | 500,
  );
}
