# ============================================
# mov 口コミ分析 AI — 本番用 Dockerfile
# ============================================
#
# マルチステージビルドによる最適化:
# 1. ビルドステージ: TypeScript のコンパイル
# 2. 本番ステージ: 最小限の依存で実行
#
# イメージサイズ: 約 200MB（alpine ベース）
# セキュリティ: 非 root ユーザーで実行

# ============================================
# Stage 1: ビルド
# ============================================
FROM node:22-alpine AS builder

# pnpm のインストール
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# 依存ファイルのコピー（キャッシュ活用）
COPY package.json pnpm-lock.yaml* ./

# 依存インストール
RUN pnpm install --frozen-lockfile --prod=false

# ソースコードのコピー
COPY . .

# TypeScript のコンパイル
RUN pnpm run build

# ============================================
# Stage 2: 本番実行
# ============================================
FROM node:22-alpine AS production

# セキュリティ: 非 root ユーザーの作成
RUN addgroup -g 1001 -S appgroup && \
    adduser -S appuser -u 1001 -G appgroup

# pnpm のインストール
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# ビルド成果物のコピー
COPY --from=builder --chown=appuser:appgroup /app/dist ./dist
COPY --from=builder --chown=appuser:appgroup /app/node_modules ./node_modules
COPY --from=builder --chown=appuser:appgroup /app/package.json ./

# プロダクション依存のみに絞る
RUN pnpm prune --prod

# 非 root ユーザーに切り替え
USER appuser

# ポート公開
EXPOSE 3000

# ヘルスチェック
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

# アプリケーション起動
CMD ["node", "dist/index.js"]
