<script setup lang="ts">
import type { AnalysisResult } from '../api/client'

defineProps<{ result: AnalysisResult }>()

const sentimentColors: Record<string, string> = {
  positive: 'bg-green-100 text-green-800 border-green-300',
  negative: 'bg-red-100 text-red-800 border-red-300',
  neutral: 'bg-gray-100 text-gray-800 border-gray-300',
  mixed: 'bg-yellow-100 text-yellow-800 border-yellow-300'
}

const sentimentLabels: Record<string, string> = {
  positive: 'ポジティブ 😊',
  negative: 'ネガティブ 😞',
  neutral: 'ニュートラル 😐',
  mixed: '混合 🤔'
}

function scoreColor(score: number): string {
  if (score >= 0.5) return 'bg-green-500'
  if (score >= 0) return 'bg-green-300'
  if (score >= -0.5) return 'bg-yellow-400'
  return 'bg-red-400'
}

function ratingColor(value: number): string {
  if (value >= 4) return 'bg-green-500'
  if (value >= 3) return 'bg-blue-500'
  if (value >= 2) return 'bg-yellow-500'
  return 'bg-red-500'
}
</script>

<template>
  <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-5">
    <h2 class="text-lg font-semibold text-gray-800">📊 分析結果</h2>

    <!-- Sentiment -->
    <div class="flex items-center gap-4">
      <span :class="['px-4 py-2 rounded-full text-sm font-bold border', sentimentColors[result.sentiment]]">
        {{ sentimentLabels[result.sentiment] }}
      </span>
      <div class="flex-1">
        <div class="flex justify-between text-xs text-gray-500 mb-1">
          <span>-1.0</span>
          <span class="font-medium">{{ result.sentimentScore.toFixed(2) }}</span>
          <span>+1.0</span>
        </div>
        <div class="h-3 bg-gray-200 rounded-full overflow-hidden">
          <div
            :class="['h-full rounded-full transition-all', scoreColor(result.sentimentScore)]"
            :style="{ width: `${((result.sentimentScore + 1) / 2) * 100}%` }"
          ></div>
        </div>
      </div>
    </div>

    <!-- Ratings -->
    <div>
      <h3 class="text-sm font-medium text-gray-700 mb-3">評価ポイント</h3>
      <div class="grid grid-cols-5 gap-3">
        <div v-for="(value, key) in result.ratings" :key="key" class="text-center">
          <div class="text-xs text-gray-500 mb-1 capitalize">{{ key }}</div>
          <div class="h-2 bg-gray-200 rounded-full overflow-hidden mb-1">
            <div
              :class="['h-full rounded-full', ratingColor(value)]"
              :style="{ width: `${(value / 5) * 100}%` }"
            ></div>
          </div>
          <div class="text-sm font-bold text-gray-700">{{ value.toFixed(1) }}</div>
        </div>
      </div>
    </div>

    <!-- Keywords -->
    <div v-if="result.keywords && result.keywords.length > 0">
      <h3 class="text-sm font-medium text-gray-700 mb-2">キーワード</h3>
      <div class="flex flex-wrap gap-2">
        <span
          v-for="kw in result.keywords"
          :key="kw"
          class="px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-sm border border-blue-200"
        >
          {{ kw }}
        </span>
      </div>
    </div>

    <!-- Summary -->
    <div>
      <h3 class="text-sm font-medium text-gray-700 mb-2">要約</h3>
      <p class="text-gray-600 bg-gray-50 rounded-lg p-3 text-sm leading-relaxed">
        {{ result.summary }}
      </p>
    </div>

    <!-- Reply Suggestion -->
    <div>
      <h3 class="text-sm font-medium text-gray-700 mb-2">返信案</h3>
      <p class="text-gray-600 bg-green-50 rounded-lg p-3 text-sm leading-relaxed border border-green-200">
        {{ result.replySuggestion }}
      </p>
    </div>

    <!-- Meta -->
    <div class="flex justify-between text-xs text-gray-400 pt-3 border-t border-gray-100">
      <span>モデル: {{ result.modelUsed }}</span>
      <span>処理時間: {{ result.processingTimeMs }}ms</span>
    </div>
  </div>
</template>
