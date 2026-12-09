# ==============================================================================
# GRAND THEFT IMPERIAL — Production Multi-Stage Dockerfile
# Stage 1: Builds the Vite + Three.js production bundle
# Stage 2: Serves static assets & 3D GLBs via lightweight Nginx (supports $PORT)
# ==============================================================================

FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

COPY index.html ./
COPY src ./src
COPY public ./public

RUN npm run build

# ---- Lightweight Production Web Server ----
FROM nginx:1.27-alpine AS runtime

ENV PORT=8080

# Remove default nginx config and add envsubst template supporting dynamic $PORT
RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

# Copy built static bundle + Blender 3D GLBs, manifest & textures
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" || exit 1

CMD ["nginx", "-g", "daemon off;"]
