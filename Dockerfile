# Build the standalone Next.js server.
FROM node:26-slim AS build
WORKDIR /app

# Install dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
RUN npx -y pnpm@11.29.1 install --frozen-lockfile

# Copy source
COPY . .

# Build Next.js app
RUN npx -y pnpm@11.29.1 build

# Production image
FROM node:26-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Copy only the traced production server and static assets.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

# Keep application files root-owned; grant runtime write access only to the Next.js cache.
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs && \
    mkdir -p .next/cache && \
    chown nextjs:nodejs .next/cache

USER nextjs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/api/live', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start the standalone server.
CMD ["node", "server.js"]
