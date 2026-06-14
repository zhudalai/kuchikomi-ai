/**
 * ============================================
 * ワークフロー単体テスト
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

describe("preprocessText", () => {
  let preprocessText: (text: string) => string;

  beforeAll(async () => {
    const mod = await import("../src/mastra/workflows/kuchikomi-analysis-workflow.js");
    preprocessText = mod.preprocessText;
  });

  it("HTML タグを除去する", () => {
    expect(preprocessText("<p>ラーメンが<strong>美味しい</strong></p>")).toBe("ラーメンが美味しい");
  });

  it("余分な空白を正規化する", () => {
    // \s+ 匹配多个连续空格，替换为单个空格
    expect(preprocessText("ラーメン   が     美味しい")).toBe("ラーメン が 美味しい");
  });

  it("前後の空白を除去する", () => {
    expect(preprocessText("  ラーメンが美味しい  ")).toBe("ラーメンが美味しい");
  });

  it("空文字を返す", () => {
    expect(preprocessText("   ")).toBe("");
  });
});

describe("generateReplySuggestion", () => {
  let generateReplySuggestion: (sentiment: string, summary: string, keywords: string[]) => string;

  beforeAll(async () => {
    const mod = await import("../src/mastra/workflows/kuchikomi-analysis-workflow.js");
    generateReplySuggestion = mod.generateReplySuggestion;
  });

  it("ポジティブな口コミに対して感謝の返信を生成する", () => {
    const result = generateReplySuggestion("positive", "料理が美味しかった", ["美味しい", "ラーメン"]);
    expect(result).toContain("ありがとうございます");
    expect(result).toContain("ラーメン");
  });

  it("ネガティブな口コミに対して改善の返信を生成する", () => {
    const result = generateReplySuggestion("negative", "待ち時間が長かった", ["待ち時間", "長い"]);
    expect(result).toContain("改善");
  });

  it("ニュートラルな口コミに対して中立的な返信を生成する", () => {
    const result = generateReplySuggestion("neutral", "普通の味だった", ["普通", "味"]);
    expect(result).toContain("ご来店");
  });
});

describe("KuchikomiAnalysisInputSchema", () => {
  let KuchikomiAnalysisInputSchema: { safeParse: (input: unknown) => { success: boolean; data?: unknown } };

  beforeAll(async () => {
    const mod = await import("../src/mastra/workflows/kuchikomi-analysis-workflow.js");
    KuchikomiAnalysisInputSchema = mod.KuchikomiAnalysisInputSchema;
  });

  it("有効な入力をバリデーション通過する", () => {
    const result = KuchikomiAnalysisInputSchema.safeParse({
      reviewText: "ラーメンが美味しかった",
      shopId: "store-001",
      category: "restaurant",
    });
    expect(result.success).toBe(true);
  });

  it("空の reviewText を拒否する", () => {
    const result = KuchikomiAnalysisInputSchema.safeParse({
      reviewText: "",
      shopId: "store-001",
    });
    expect(result.success).toBe(false);
  });

  it("category のデフォルト値が restaurant", () => {
    const result = KuchikomiAnalysisInputSchema.safeParse({
      reviewText: "テスト",
      shopId: "store-001",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.data as { category: string }).category).toBe("restaurant");
    }
  });

  it("shopId がない場合を拒否する", () => {
    const result = KuchikomiAnalysisInputSchema.safeParse({
      reviewText: "テスト",
    });
    expect(result.success).toBe(false);
  });
});
