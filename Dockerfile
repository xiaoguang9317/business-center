# 1) build the React frontend into backend/web/dist
FROM node:24-alpine AS web
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2) build the Go server with the frontend embedded
FROM golang:1.26-alpine AS build
WORKDIR /src/backend
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
COPY --from=web /src/backend/web/dist ./web/dist
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server && mkdir -p /out/data

# 3) minimal runtime image
FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=build /out/server /app/server
# owned by the nonroot user so the signing key can be created in the volume
COPY --from=build --chown=65532:65532 /out/data /app/data
ENV ADDR=:8080 SIGNING_KEY_FILE=/app/data/ed25519.seed
EXPOSE 8080
ENTRYPOINT ["/app/server"]
