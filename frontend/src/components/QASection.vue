<script setup lang="ts">
import { ref } from 'vue'
import { askQuestion } from '../api/client'
import type { QAResult } from '../api/client'

const shopId = ref('s1')
const question = ref('寿司 海風の寿司は美味しいですか？')
const result = ref<QAResult | null>(null)
const loading = ref(false)
const error = ref('')

const sampleQuestions = [
  { shopId: 's1', q: '寿司 海風の寿司は美味しいですか？' },
  { shopId: 's2', q: 'ラーメン 龍のスープはどうですか？' },
  { shopId: 's3', q: 'イタリアン ベッラのパスタは美味しいですか？' },
  { shopId: 's4', q: '焼肉 炎の肉の質はどうですか？' },
  { shopId: 's5', q: 'カフェ・ブルーの雰囲気は？' },
]

async function handleAsk() {
  if (!question.value.trim()) {
    error.value = '質問を入力してください'
    return
  }
  loading.value = true
  error.value = ''
  result.value = null
  try {
    const res = await askQuestion(question.value, shopId.value)
    if (res.success) {
      result.value = res.data
    } else {
      error.value = (res as any).error || '回答取得に失敗しました'
    }
  } catch (e: any) {
    error.value = 'API 接続エラー: ' + e.message
  } finally {
    loading.value = false
  }
}

function useSample(item: { shopId: string; q: string }) {
  shopId.value = item.shopId
  question.value = item.q
}
</script>

<template>
  <div class="space-y-6">
    <!-- Input -->
    <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <h2 class="text-lg font-semibold text-gray-800 mb-4">💬 口コミ Q&A</h2>

      <div class="mb-4">
        <label class="block text-sm font-medium text-gray-700 mb-1">店舗 ID</label>
        <input
          v-model="shopId"
          type="text"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          placeholder="s1"
        />
      </div>

      <div class="mb-3">
        <label class="block text-sm font-medium text-gray-700 mb-1">質問</label>
        <textarea
          v-model="question"
          rows="3"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          placeholder="日本語で質問してください..."
        ></textarea>
      </div>

      <!-- Sample questions -->
      <div class="mb-4">
        <p class="text-xs text-gray-500 mb-2">サンプル質問:</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="q in sampleQuestions"
            :key="q"
            @click="useSample(q)"
            class="text-xs px-3 py-1 bg-gray-100 text-gray-600 rounded-full hover:bg-blue-50 hover:text-blue-600 transition-colors"
          >
            {{ q.length > 20 ? q.substring(0, 20) + '...' : q }}
          </button>
        </div>
      </div>

      <button
        @click="handleAsk"
        :disabled="loading"
        class="w-full bg-indigo-600 text-white py-3 px-6 rounded-lg font-medium hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
      >
        <span v-if="loading">⏳ 回答生成中...</span>
        <span v-else>🔮 質問する</span>
      </button>

      <p v-if="error" class="mt-3 text-sm text-red-600">{{ error }}</p>
    </div>

    <!-- Result -->
    <div v-if="result" class="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
      <h3 class="text-lg font-semibold text-gray-800">回答</h3>

      <div class="bg-indigo-50 rounded-lg p-4 border border-indigo-200">
        <p class="text-gray-700 leading-relaxed">{{ result.answer }}</p>
      </div>

      <!-- Confidence -->
      <div class="flex items-center gap-3">
        <span class="text-sm text-gray-500">信頼度:</span>
        <div class="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
          <div
            class="h-full bg-indigo-500 rounded-full transition-all"
            :style="{ width: `${result.confidence * 100}%` }"
          ></div>
        </div>
        <span class="text-sm font-medium text-indigo-600">{{ (result.confidence * 100).toFixed(0) }}%</span>
      </div>

      <!-- Related Questions -->
      <div v-if="result.relatedQuestions && result.relatedQuestions.length > 0">
        <h4 class="text-sm font-medium text-gray-700 mb-2">関連質問</h4>
        <ul class="space-y-1">
          <li
            v-for="rq in result.relatedQuestions"
            :key=" rq"
            class="text-sm text-blue-600 hover:text-blue-800 cursor-pointer"
            @click="question = rq"
          >
            → {{ rq }}
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
