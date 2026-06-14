FROM node:22-alpine AS runtime
WORKDIR /app
COPY dist ./dist
COPY public ./public
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts --legacy-peer-deps
EXPOSE 3000
CMD ["node", "dist/index.js"]
