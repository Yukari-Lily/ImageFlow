FROM golang:1.24-alpine AS builder
ENV GO111MODULE=on
WORKDIR /app

RUN apk add --no-cache git gcc musl-dev vips-dev libheif-dev

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=1 GOOS=linux go test ./config ./handlers ./utils/... && \
    CGO_ENABLED=1 GOOS=linux go build -trimpath -ldflags="-s -w" -o imageflow .

FROM alpine:3.21
WORKDIR /app

RUN apk add --no-cache ca-certificates vips libheif tzdata && \
    mkdir -p \
      /app/static/images/original/landscape \
      /app/static/images/original/portrait \
      /app/static/images/landscape/webp \
      /app/static/images/landscape/avif \
      /app/static/images/portrait/webp \
      /app/static/images/portrait/avif \
      /app/static/images/gif \
      /app/logs \
      /app/config

COPY --from=builder /app/imageflow /app/imageflow

ENV API_KEY=""
ENV ALLOWED_ORIGINS="*"
ENV STORAGE_TYPE="local"
ENV LOCAL_STORAGE_PATH="/app/static/images"
ENV S3_ENDPOINT=""
ENV S3_REGION=""
ENV S3_ACCESS_KEY=""
ENV S3_SECRET_KEY=""
ENV S3_BUCKET=""
ENV S3_ACL="public-read"
ENV S3_FORCE_PATH_STYLE="true"
ENV CUSTOM_DOMAIN=""
ENV MAX_UPLOAD_COUNT="20"
ENV MAX_UPLOAD_SIZE_MB="200"
ENV IMAGE_QUALITY="80"
ENV WORKER_THREADS="4"
ENV WORKER_POOL_SIZE="10"
ENV SPEED="5"
ENV CLEANUP_INTERVAL="1"
ENV METADATA_STORE_TYPE="redis"
ENV REDIS_HOST="localhost"
ENV REDIS_PORT="6379"
ENV REDIS_PASSWORD=""
ENV REDIS_DB="0"
ENV REDIS_TLS_ENABLED="false"
ENV DEBUG_MODE="false"

EXPOSE 8686

CMD ["./imageflow"]
