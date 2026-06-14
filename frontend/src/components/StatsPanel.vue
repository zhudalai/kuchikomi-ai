<script setup lang="ts">
import { ref } from 'vue'
import { getStats } from '../api/client'
import type { ShopStats } from '../api/client'

const shopId = ref('s1')
const stats = ref<ShopStats | null>(null)
const loading = ref(false)
const error = ref('')

async function handleQuery() {
  if (!shopId.value.trim()) {
    error.value = '店舗 ID を入力してください'
    return
  }
  loading.value = true
  error.value = ''
  stats.value = null
  try {
    const res = await getStats(shopId.value)
    if (res.success || (res as any).status === 'success') {
      stats.value = res.data
    } else {
      throw new Error((res as any).error || '統計取得に失敗しました')
    }
  } catch (e: any) {
    error.value = 'API 接続エラー: ' + e.message
  } finally {
    loading.value = false
  }
}

const sentimentLabels: Record<string, { label: string; color: string }> = {
  positive: { label: 'ポジティブ', color: 'bg-green-500' },
  negative: { label: 'ネガティブ', color: 'bg-red-500' },
  neutral: { label: 'ニュートラル', color: 'bg-gray-400' },
  mixed: { label: '混合', color: 'bg-yellow-400' },
}

function ratingColor(value: number): string {
  if (value >= 4) return 'bg-green-500'
  if (value >= 3) return 'bg-blue-500'
  if (value >= 2) return 'bg-yellow-500'
  return 'bg-red-500'
}
</script>

<template>
  <div class="space-y-6">
    <!-- Input -->
    <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <h2 class="text-lg font-semibold text-gray-800 mb-4">📊 店舗統計</h2>

      <div class="flex gap-3 mb-4">
        <input
          v-model="shopId"
          type="text"
          class="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          placeholder="店舗 ID (例: s1)"
        />
        <button
          @click="handleQuery"
          :disabled="loading"
          class="px-6 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
        >
          <span v-if="loading">⏳</span>
          <span v-else>📊</span>
        </button>
      </div>

      <p v-if="error" class="mt-2 text-sm text-red-600">{{ error }}</p>
    </div>

    <!-- Stats Result -->
    <div v-if="stats" class="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-6">
      <h3 class="text-lg font-semibold text-gray-800">
        {{ stats.shop_id }} の統計
      </h3>

      <!-- Summary Cards -->
      <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
        <div class="bg-blue-50 rounded-lg p-4 text-center border border-blue-200">
          <div class="text-2xl font-bold text-blue-600">{{ stats.total_reviews }}</div>
          <div class="text-sm text-gray-500">総评论数</div>
        </div>
        <div class="bg-indigo-50 rounded-lg p-4 text-center border border-indigo-200">
          <div class="text-2xl font-bold text-indigo-600">{{ stats.average_sentiment.toFixed(2) }}</div>
          <div class="text-sm text-gray-500">平均感情スコア</div>
        </div>
        <div class="col-span-2 md:col-span-1 bg-green-50 rounded-lg p-4 text-center border border-green-200">
          <div class="text-2xl font-bold text-green-600">
            {{ ((stats.average_ratings.food + stats.average_ratings.service + stats.average_ratings.atmosphere + stats.average_ratings.price + stats.average_ratings.cleanliness) / 5).toFixed(1) }}
          </div>
          <div class="text-sm text-gray-500">総合評価</div>
        </div>
      </div>

      <!-- Average Ratings -->
      <div>
        <h4 class="text-sm font-medium text-gray-700 mb-3">平均評価</h4>
        <div class="space-y-2">
          <div v-for="(value, key) in stats.average_ratings" :key="key" class="flex items-center gap-3">
            <span class="w-20 text-sm text-gray-500 capitalize">{{ key }}</span>
            <div class="flex-1 h-3 bg-gray-200 rounded-full overflow-hidden">
              <div
                :class="['h-full rounded-full transition-all', ratingColor(value)]"
                :style="{ width: `${(value / 5) * 100}%` }"
              ></div>
            </div>
            <span class="w-10 text-sm font-medium text-gray-700 text-right">{{ value.toFixed(1) }}</span>
          </div>
        </div>
      </div>

      <!-- Sentiment Distribution -->
      <div v-if="stats.sentiment_distribution">
        <h4 class="text-sm font-medium text-gray-700 mb-3">感情分布</h4>
        <div class="space-y-2">
          <div
            v-for="(count, sentiment) in stats.sentiment_distribution"
            :key="sentiment"
            class="flex items-center gap-3"
          >
            <span class="w-24 text-sm text-gray-500">{{ sentimentLabels[sentiment]?.label || sentiment }}</span>
            <div class="flex-1 h-5 bg-gray-100 rounded-full overflow-hidden">
              <div
                :class="['h-full rounded-full', sentimentLabels[sentiment]?.color || 'bg-gray-400']"
                :style="{ width: stats.total_reviews > 0 ? `${(count / stats.total_reviews) * 100}%` : '0%' }"
              ></div>
            </div>
            <span class="w-12 text-sm font-medium text-gray-700 text-right">{{ count }}件</span>
          </div>
        </div>
      </div>

      <!-- Top Keywords -->
      <div v-if="stats.top_keywords && stats.top_keywords.length > 0">
        <h4 class="text-sm font-medium text-gray-700 mb-2">トップキーワード</h4>
        <div class="flex flex-wrap gap-2">
          <span
            v-for="kw in stats.top_keywords"
            :key="kw"
            class="px-3 py-1 bg-purple-50 text-purple-700 rounded-full text-sm border border-purple-200"
          >
            {{ kw }}
          </span>
        </div>
      </div>
    </div>

    <!-- Empty state -->
    <div v-else-if="!loading && !error" class="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
      <div class="text-4xl mb-4">📊</div>
      <p class="text-gray-500">店舗 ID を入力して統計を確認してください</p>
    </div>
  </div>
</template>
