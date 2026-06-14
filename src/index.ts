/**
 * ============================================
 * mov 口コミ分析 AI — メインエントリーポイント
 * ============================================
 *
 * Hono API サーバーを起動し、以下のエンドポイントを提供する：
 * - GET  /api/health     — ヘルスチェック
 * - POST /api/analyze    — 口コミ分析
 * - POST /api/qa         — 口コミ Q&A
 * - GET  /api/reviews    — 口コミ一覧
 * - POST /api/ingest     — データ投入
 */

import "dotenv/config";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "@hono/node-server/serve-static";
import { api } from "./routes/api.js";
import { legacyApi } from "./routes/legacy-api.js";
import { initializeDatabase, pool, seedDatabase } from "./mastra/index.js";
import { shutdownLangfuse } from "./services/langfuse.js";
import path from "node:path";

const app = new Hono();

// CORS ミドルウェア
app.use("*", cors());

// API ルーターのマウント
app.route("/api", api);
app.route("/api/v1/kuchikomi", legacyApi);

// フロントエント静的ファイル配信
app.use("/*", serveStatic({ root: "./public" }));
app.get("*", serveStatic({ path: "./public/index.html" }));

// ルート
app.get("/", (c) => {
  return c.json({
    service: "mov-kuchikomi-ai",
    version: "0.1.0",
    description: "mov 株式会社 口コミ分析 AI システム",
    endpoints: {
      "GET  /api/health": "ヘルスチェック",
      "POST /api/analyze": "口コミ分析",
      "POST /api/qa": "口コミ Q&A",
      "GET  /api/reviews": "口コミ一覧",
      "POST /api/ingest": "データ投入",
    },
  });
});

// サーバー起動
const PORT = Number(process.env.PORT) || 3000;

async function start() {
  console.log("=== 口コミ分析 AI システム ===\n");

  // データベース初期化 + シード
  try {
    await initializeDatabase();
    // データが少ない場合のみシード実行
    const countResult = await pool.query("SELECT COUNT(*) FROM kuchikomi_reviews");
    const count = parseInt(countResult.rows[0].count);
    if (count < 10) {
      console.log(`[seed] データが ${count} 件のみのため、サンプルデータを投入します...`);
      await seedDatabase(null); // pool 直接使用
      const afterCount = await pool.query("SELECT COUNT(*) FROM kuchikomi_reviews");
      console.log(`[seed] 投入完了: ${afterCount.rows[0].count} 件`);
    } else {
      console.log(`[seed] データが ${count} 件存在するため、シードをスキップします`);
    }
  } catch (err) {
    console.error("[server] DB 初期化エラー（続行）:", err);
  }

  // サーバー起動
  serve({ fetch: app.fetch, port: PORT }, (info) => {
    console.log(`\n[server] 起動完了: http://localhost:${info.port}`);
    console.log(`[server] API ドキュメント: http://localhost:${info.port}/`);
    console.log(`[server] ヘルスチェック: http://localhost:${info.port}/api/health\n`);
  });
}

// シャットダウン処理
process.on("SIGINT", async () => {
  console.log("\n[server] シャットダウン...");
  await pool.end();
  await shutdownLangfuse();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  console.log("\n[server] シャットダウン...");
  await pool.end();
  await shutdownLangfuse();
  process.exit(0);
});

start();
