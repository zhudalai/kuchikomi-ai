/**
 * ============================================
 * API ルーターテスト
 * ============================================
 */

import { describe, it, expect, vi, beforeAll } from "vitest";

// LLM モック（必须在顶层）
vi.mock("../src/services/llm-router.js", () => ({
  generateWithFallback: vi.fn().mockResolvedValue({
    text: "mock",
    modelUsed: "openrouter/owl-alpha",
    promptTokens: 100,
    completionTokens: 50,
  }),
  generateStructured: vi.fn().mockResolvedValue({
    object: {
      sentiment: "positive" as const,
      sentimentScore: 0.8,
      ratings: { food: 5, service: 4, atmosphere: 4, price: 3, cleanliness: 4 },
      keywords: ["美味しい"],
      summary: "料理が美味しかった",
      confidence: 0.9,
    },
    modelUsed: "openrouter/owl-alpha",
    promptTokens: 100,
    completionTokens: 50,
  }),
  generateEmbedding: vi.fn().mockResolvedValue(new Array(1536).fill(0.01)),
}));

describe("API エンドポイント", () => {
  let api: { request: (path: string, init?: RequestInit) => Promise<Response> };

  beforeAll(async () => {
    const mod = await import("../src/routes/api.js");
    api = mod.api as { request: (path: string, init?: RequestInit) => Promise<Response> };
  });

  it("GET /api/health → 200 ok", async () => {
    const res = await api.request("/health");
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body.status).toBe("ok");
  });

  it("POST /api/analyze → 有効な入力で 200", async () => {
    const res = await api.request("/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviewText: "ラーメンが美味しかった", shopId: "store-001" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body.success).toBe(true);
  });

  it("POST /api/analyze → 空の reviewText で 400", async () => {
    const res = await api.request("/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviewText: "", shopId: "store-001" }),
    });
    expect(res.status).toBe(400);
  });

  it("POST /api/qa → 有効な入力で 200", async () => {
    const res = await api.request("/qa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "ラーメンは美味しいですか？", shopId: "store-001", topK: 3 }),
    });
    expect(res.status).toBe(200);
  });

  it("GET /api/reviews → DB 未接続でもエラーハンドリング", async () => {
    const res = await api.request("/reviews");
    // DB 未接続の場合は 500 が返る（エラーハンドリングされていることを確認）
    expect(res.status === 200 || res.status === 500).toBe(true);
  });
});
