<script setup lang="ts">
import { ref } from 'vue'
import { analyzeReview } from '../api/client'
import type { AnalysisResult } from '../api/client'
import AnalysisResultView from './AnalysisResult.vue'

const shopId = ref('s1')
const shopName = ref('寿司 海風')
const reviewText = ref('ネタが新鮮で、シャリの温度もちょうど良かったです。カウンターで職人さんの技を間近に見られるのも魅力。特にお刺身の盛り合わせは絶品でした。また来たいです！')
const result = ref<AnalysisResult | null>(null)
const loading = ref(false)
const error = ref('')

async function handleAnalyze() {
  if (!reviewText.value.trim()) {
    error.value = '口コミテキストを入力してください'
    return
  }
  loading.value = true
  error.value = ''
  result.value = null
  try {
    const res = await analyzeReview(reviewText.value, shopId.value, shopName.value)
    if (res.success) {
      result.value = res.data
    } else {
      error.value = (res as any).error || '分析に失敗しました'
    }
  } catch (e: any) {
    error.value = 'API 接続エラー: ' + e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Input Form -->
    <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <h2 class="text-lg font-semibold text-gray-800 mb-4">📝 口コミを入力</h2>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">店舗 ID</label>
          <input
            v-model="shopId"
            type="text"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            placeholder="store-001"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">店舗名</label>
          <input
            v-model="shopName"
            type="text"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            placeholder="寿司 海風"
          />
        </div>
      </div>

      <div class="mb-4">
        <label class="block text-sm font-medium text-gray-700 mb-1">口コミテキスト</label>
        <textarea
          v-model="reviewText"
          rows="4"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          placeholder="日本語の口コミを入力してください..."
        ></textarea>
      </div>

      <button
        @click="handleAnalyze"
        :disabled="loading"
        class="w-full bg-blue-600 text-white py-3 px-6 rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
      >
        <span v-if="loading">⏳ 分析中...</span>
        <span v-else>🔍 分析する</span>
      </button>

      <p v-if="error" class="mt-3 text-sm text-red-600">{{ error }}</p>
    </div>

    <!-- Result -->
    <AnalysisResultView v-if="result" :result="result" />
  </div>
</template>
