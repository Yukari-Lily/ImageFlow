package utils

import (
	"context"
	"fmt"
	"time"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
)

// ImageMetadata stores metadata persisted in Redis for an image.
type ImageMetadata struct {
	ID           string           `json:"id"`
	OriginalName string           `json:"originalName"`
	UploadTime   time.Time        `json:"uploadTime"`
	Format       string           `json:"format"`
	Orientation  string           `json:"orientation"`
	Tags         []string         `json:"tags"`
	Width        int              `json:"width,omitempty"`
	Height       int              `json:"height,omitempty"`
	Sizes        map[string]int64 `json:"sizes"`
	Paths        struct {
		Original string `json:"original"`
		WebP     string `json:"webp"`
	} `json:"paths"`
}

// MetadataStore defines Redis metadata operations used by handlers.
type MetadataStore interface {
	SaveMetadata(ctx context.Context, metadata *ImageMetadata) error
	GetMetadata(ctx context.Context, id string) (*ImageMetadata, error)
	DeleteMetadata(ctx context.Context, id string) error
}

// MetadataManager is the global Redis metadata store instance.
var MetadataManager MetadataStore

// InitMetadataStore connects to Redis and fails fast if unavailable.
func InitMetadataStore(cfg *config.Config) error {
	if err := InitRedisClient(cfg); err != nil {
		return fmt.Errorf("failed to connect to Redis: %w", err)
	}
	MetadataManager = NewRedisMetadataStore()
	logger.Info("Redis metadata store initialized")
	return nil
}
