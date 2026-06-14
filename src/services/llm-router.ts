/**
 * LLM Router - OpenRouter + fallback chain
 */

import { generateText, generateObject } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

interface ModelConfig {
  modelId: string;
  displayName: string;
}

const MODEL_CHAIN: ModelConfig[] = [
  { modelId: "openrouter/owl-alpha", displayName: "OWL Alpha" },
];

interface LLMRequestOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
  system?: string;
}

const openaiClient = createOpenAI({
  apiKey: process.env.OPENROUTER_API_KEY ?? "",
  baseURL: "https://openrouter.ai/api/v1",
});

/** タイムアウト付き LLM 呼び出し */
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () => reject(new Error(`Timeout after ${ms}ms`)));
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function generateWithFallback(
  prompt: string,
  options?: LLMRequestOptions,
): Promise<{ text: string; modelUsed: string; promptTokens: number; completionTokens: number }> {
  const models = options?.model
    ? [MODEL_CHAIN.find((m) => m.modelId === options.model) ?? MODEL_CHAIN[0]!]
    : MODEL_CHAIN;

  let lastError: Error | null = null;

  for (const modelConfig of models) {
    try {
      const { text, usage, finishReason } = await withTimeout(
        generateText({
          model: openaiClient(modelConfig.modelId),
          prompt,
          maxTokens: options?.maxTokens ?? 1024,
          temperature: options?.temperature ?? 0.3,
          system: options?.system,
        }),
        15000,
      );

      console.log(`[llm] OK: ${modelConfig.displayName} tokens=${usage.promptTokens + usage.completionTokens}`);

      return {
        text,
        modelUsed: modelConfig.modelId,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
      };
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error(String(err));
      console.warn(`[llm] FAIL: ${modelConfig.displayName} - ${lastError.message}`);
    }
  }

  throw new Error(`[llm] All models failed. Last error: ${lastError?.message}`);
}

export async function generateStructured<T extends z.ZodType>(
  prompt: string,
  schema: T,
  options?: LLMRequestOptions,
): Promise<{ object: z.infer<T>; modelUsed: string; promptTokens: number; completionTokens: number }> {
  const models = options?.model
    ? [MODEL_CHAIN.find((m) => m.modelId === options.model) ?? MODEL_CHAIN[0]!]
    : MODEL_CHAIN;

  let lastError: Error | null = null;

  for (const modelConfig of models) {
    try {
      const { object, usage, finishReason } = await withTimeout(
        generateObject({
          model: openaiClient(modelConfig.modelId),
          prompt,
          schema,
          maxTokens: options?.maxTokens ?? 2048,
          temperature: options?.temperature ?? 0.3,
          system: options?.system,
        }),
        15000,
      );

      console.log(`[llm] structured OK: ${modelConfig.displayName}`);

      return {
        object,
        modelUsed: modelConfig.modelId,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
      };
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error(String(err));
      console.warn(`[llm] structured FAIL: ${modelConfig.displayName} - ${lastError.message}`);
    }
  }

  throw new Error(`[llm] All models failed. Last error: ${lastError?.message}`);
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const response = await withTimeout(
    fetch("https://openrouter.ai/api/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY ?? ""}`,
      },
      body: JSON.stringify({
        model: "openai/text-embedding-3-small",
        input: text,
        dimensions: 1536,
      }),
    }),
    15000,
  );

  if (!response.ok) {
    throw new Error(`Embedding API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as { data: Array<{ embedding: number[] }> };
  return data.data[0]!.embedding;
}

export function getAvailableModels(): ModelConfig[] {
  return [...MODEL_CHAIN];
}

export function getDefaultModel(): ModelConfig {
  return MODEL_CHAIN[0]!;
}
