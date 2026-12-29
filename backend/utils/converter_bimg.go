package utils

import (
	"fmt"
	"os"
	"strconv"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"github.com/h2non/bimg"
	"go.uber.org/zap"
)

// InitVips initializes libvips and the bounded conversion worker pool.
func InitVips(cfg *config.Config) {
	_ = os.Setenv("VIPS_CONCURRENCY", strconv.Itoa(cfg.WorkerThreads))
	bimg.Initialize()
	InitWorkerPool(cfg)
	logger.Info("Initialized libvips worker pool",
		zap.Int("vips_threads", cfg.WorkerThreads),
		zap.Int("pool_workers", cfg.WorkerPoolSize))
}

// ConvertToWebPWithBimg converts static image data to WebP using libvips.
func ConvertToWebPWithBimg(data []byte, cfg *config.Config) ([]byte, error) {
	return GetWorkerPool().ProcessTask(func() ([]byte, error) {
		if len(data) == 0 {
			return nil, fmt.Errorf("empty image data")
		}

		result, err := bimg.NewImage(data).Process(bimg.Options{
			Type:    bimg.WEBP,
			Quality: cfg.ImageQuality,
		})
		if err != nil {
			logger.Error("WebP conversion failed", zap.Error(err))
			return nil, fmt.Errorf("webp conversion failed: %v", err)
		}
		return result, nil
	})
}
