<script setup lang="ts">
import { ref } from 'vue'
import ReviewInput from './components/ReviewInput.vue'
import AnalysisResult from './components/AnalysisResult.vue'
import QASection from './components/QASection.vue'
import StatsPanel from './components/StatsPanel.vue'

const activeTab = ref<'analyze' | 'qa' | 'stats'>('analyze')
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
    <!-- Header -->
    <header class="bg-white shadow-sm border-b border-gray-200">
      <div class="max-w-6xl mx-auto px-4 py-4">
        <h1 class="text-2xl font-bold text-gray-800">
          🍣 口コミ分析 AI
        </h1>
        <p class="text-sm text-gray-500 mt-1">
          日本語口コミの感情分析・返信提案・Q&A システム
        </p>
      </div>
    </header>

    <!-- Tab Navigation -->
    <nav class="bg-white border-b border-gray-200">
      <div class="max-w-6xl mx-auto px-4">
        <div class="flex space-x-1">
          <button
            @click="activeTab = 'analyze'"
            :class="[
              'px-6 py-3 text-sm font-medium transition-colors',
              activeTab === 'analyze'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            ]"
          >
            📝 感情分析
          </button>
          <button
            @click="activeTab = 'qa'"
            :class="[
              'px-6 py-3 text-sm font-medium transition-colors',
              activeTab === 'qa'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            ]"
          >
            💬 Q&A
          </button>
          <button
            @click="activeTab = 'stats'"
            :class="[
              'px-6 py-3 text-sm font-medium transition-colors',
              activeTab === 'stats'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            ]"
          >
            📊 統計
          </button>
        </div>
      </div>
    </nav>

    <!-- Content -->
    <main class="max-w-6xl mx-auto px-4 py-8">
      <ReviewInput v-if="activeTab === 'analyze'" />
      <QASection v-if="activeTab === 'qa'" />
      <StatsPanel v-if="activeTab === 'stats'" />
    </main>

    <!-- Footer -->
    <footer class="bg-white border-t border-gray-200 mt-12">
      <div class="max-w-6xl mx-auto px-4 py-4 text-center text-sm text-gray-400">
        mov Kuchikomi AI — TypeScript + Vue 3 + OpenRouter + pgVector
      </div>
    </footer>
  </div>
</template>
