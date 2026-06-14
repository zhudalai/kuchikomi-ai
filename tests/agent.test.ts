/**
 * ============================================
 * Agent 単体テスト
 * ============================================
 */

import { describe, it, expect, vi } from "vitest";

// LLM モック
vi.mock("../src/services/llm-router.js", () => ({
  generateStructured: vi.fn().mockResolvedValue({
    object: {
      sentiment: "positive" as const,
      sentimentScore: 0.9,
      ratings: { food: 5, service: 4, atmosphere: 4, price: 3, cleanliness: 4 },
      keywords: ["美味しい", "ラーメン"],
      summary: "ラーメンが美味しかった",
      confidence: 0.95,
    },
    modelUsed: "openrouter/owl-alpha",
    promptTokens: 200,
    completionTokens: 100,
  }),
  generateEmbedding: vi.fn().mockResolvedValue(new Array(1536).fill(0.01)),
}));

describe("AnalysisAgent", () => {
  it("analyzeReview: 構造化結果を返す", async () => {
    const { analyzeReview } = await import("../src/mastra/agents/analysis-agent.js");
    const result = await analyzeReview("ラーメンが美味しかった");

    expect(result.sentiment).toBe("positive");
    expect(result.sentimentScore).toBeGreaterThan(0);
    expect(result.keywords.length).toBeGreaterThan(0);
    expect(result.summary).toContain("ラーメン");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("analyzeReview: ネガティブな口コミを正しく分類", async () => {
    vi.mocked(await import("../src/services/llm-router.js")).generateStructured.mockResolvedValueOnce({
      object: {
        sentiment: "negative" as const,
        sentimentScore: -0.7,
        ratings: { food: 1, service: 2, atmosphere: 2, price: 1, cleanliness: 2 },
        keywords: ["まずい", "高い"],
        summary: "料理がまずく、値段も高い",
        confidence: 0.85,
      },
      modelUsed: "openrouter/owl-alpha",
      promptTokens: 200,
      completionTokens: 100,
    });

    const { analyzeReview } = await import("../src/mastra/agents/analysis-agent.js");
    const result = await analyzeReview("料理がまずくて、値段も高かった");

    expect(result.sentiment).toBe("negative");
    expect(result.sentimentScore).toBeLessThan(0);
  });
});

describe("KuchikomiScorer", () => {
  it("evaluateSentimentAccuracy: 正解ならスコア 1.0", async () => {
    const { evaluateSentimentAccuracy } = await import("../src/mastra/evals/kuchikomi-scorer.js");
    const result = evaluateSentimentAccuracy("positive", "positive");
    expect(result.score).toBe(1);
    expect(result.metricName).toBe("sentiment_accuracy");
  });

  it("evaluateSentimentAccuracy: 不正解ならスコア 0.0", async () => {
    const { evaluateSentimentAccuracy } = await import("../src/mastra/evals/kuchikomi-scorer.js");
    const result = evaluateSentimentAccuracy("positive", "negative");
    expect(result.score).toBe(0);
  });

  it("evaluateKeywordRelevance: キーワードがテキストに含まれる", async () => {
    const { evaluateKeywordRelevance } = await import("../src/mastra/evals/kuchikomi-scorer.js");
    const result = evaluateKeywordRelevance(["ラーメン", "スープ"], "ラーメンのスープが美味しかった");
    expect(result.score).toBe(1);
  });

  it("evaluateKeywordRelevance: キーワードがテキストに含まれない", async () => {
    const { evaluateKeywordRelevance } = await import("../src/mastra/evals/kuchikomi-scorer.js");
    const result = evaluateKeywordRelevance(["寿司", "刺身"], "ラーメンが美味しかった");
    expect(result.score).toBe(0);
  });
});
