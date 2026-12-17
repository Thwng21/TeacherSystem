# TeacherOS API — build từ thư mục gốc monorepo:
#   docker build -f infrastructure/docker/api.Dockerfile -t teacheros-api .
FROM node:22-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --workspace @teacheros/api --workspace @teacheros/shared --include-workspace-root

FROM deps AS build
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w @teacheros/shared \
 && npx -w @teacheros/api prisma generate \
 && npm run build -w @teacheros/api

FROM node:22-alpine AS runtime
ENV NODE_ENV=production TZ=Asia/Ho_Chi_Minh
WORKDIR /repo
# Chromium + phông chữ để nút “Tải PDF” chạy được trên máy chủ Linux
# (Liberation Serif cùng cỡ chữ với Times New Roman; Noto đủ dấu tiếng Việt, chữ Hán, Hàn)
RUN apk add --no-cache tzdata chromium nss freetype harfbuzz ttf-liberation font-noto fontconfig && fc-cache -f \
 && addgroup -S app && adduser -S app -G app
ENV CHROME_PATH=/usr/bin/chromium-browser
# Giữ cả devDependencies để chạy được `prisma migrate deploy` và seed trong container.
COPY --from=build /repo/node_modules node_modules
COPY --from=build /repo/package.json package.json
COPY --from=build /repo/packages/shared packages/shared
COPY --from=build /repo/apps/api/package.json apps/api/package.json
COPY --from=build /repo/apps/api/dist apps/api/dist
COPY --from=build /repo/apps/api/prisma apps/api/prisma
COPY --from=build /repo/apps/api/tsconfig.json apps/api/tsconfig.json
USER app
WORKDIR /repo/apps/api
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4000/api/v1/health || exit 1
CMD ["node", "dist/main.js"]
