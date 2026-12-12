# ===== Build Stage =====
FROM node:20-slim AS builder

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Copy source code
COPY . .

# Build for production
RUN npm run build

# ===== Runtime Stage =====
FROM node:20-slim

WORKDIR /app

# Copy built assets
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

# Expose port
EXPOSE 5173

# Serve with Vite preview (or use nginx for production)
CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "5173"]
