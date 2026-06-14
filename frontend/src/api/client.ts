const API_BASE = import.meta.env.VITE_API_BASE || ''

export interface AnalysisResult {
  reviewId: string
  sentiment: 'positive' | 'negative' | 'neutral' | 'mixed'
  sentimentScore: number
  ratings: {
    food: number
    service: number
    atmosphere: number
    price: number
    cleanliness: number
  }
  keywords: string[]
  summary: string
  replySuggestion: string
  processingTimeMs: number
  modelUsed: string
}

export interface QAResult {
  answer: string
  sourceReviewIds: string[]
  sourceSnippets: { reviewId: string; snippet: string; similarity: number }[]
  confidence: number
  relatedQuestions: string[]
}

export interface ShopStats {
  shop_id: string
  total_reviews: number
  average_sentiment: number
  average_ratings: {
    food: number
    service: number
    atmosphere: number
    price: number
    cleanliness: number
  }
  sentiment_distribution: {
    positive: number
    negative: number
    neutral: number
    mixed: number
  }
  top_keywords: string[]
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`
  const options: RequestInit = {
    method: body ? 'POST' : 'GET',
  }
  if (body) {
    options.headers = { 'Content-Type': 'application/json' }
    options.body = JSON.stringify(body)
  }
  console.log('[API] Request:', options.method, url)
  const res = await fetch(url, options)
  console.log('[API] Response:', res.status, res.statusText)
  if (!res.ok) {
    const text = await res.text()
    console.error('[API] Error body:', text)
    throw new Error(`HTTP ${res.status}: ${res.statusText}`)
  }
  return res.json()
}

export function analyzeReview(reviewText: string, shopId: string, shopName?: string) {
  return request<{ success: boolean; data: AnalysisResult }>('/api/analyze', { reviewText, shopId, shopName })
}

export function askQuestion(question: string, shopId: string, topK = 5) {
  return request<{ success: boolean; data: QAResult }>('/api/qa', { question, shopId, topK })
}

export function getStats(shopId: string) {
  return request<{ success: boolean; data: ShopStats }>(`/api/v1/kuchikomi/stats?shop_id=${shopId}`)
}
