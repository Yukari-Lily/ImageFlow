FROM golang:1.24-alpine AS builder
ENV GO111MODULE=on
WORKDIR /app

RUN apk add --no-cache git gcc musl-dev vips-dev

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=1 GOOS=linux go test ./config ./handlers ./utils/... && \
    CGO_ENABLED=1 GOOS=linux go build -trimpath -ldflags="-s -w" -o imageflow .

FROM alpine:3.21
WORKDIR /app

RUN apk add --no-cache ca-certificates vips tzdata && \
    mkdir -p \
      /app/static/images/original/landscape \
      /app/static/images/original/portrait \
      /app/static/images/landscape/webp \
      /app/static/images/portrait/webp \
      /app/static/images/gif

COPY --from=builder /app/imageflow /app/imageflow

EXPOSE 8686

CMD ["./imageflow"]
