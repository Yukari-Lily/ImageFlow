package utils

import (
	"bytes"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"strings"

	_ "golang.org/x/image/webp"

	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"go.uber.org/zap"
)

// ImageFormatInfo describes a detected image format.
type ImageFormatInfo struct {
	Format    string
	Extension string
	MimeType  string
}

// DetectImageFormat detects an image's format from its binary header.
func DetectImageFormat(data []byte) (ImageFormatInfo, error) {
	_, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		logger.Error("Failed to decode image format", zap.Error(err))
		return ImageFormatInfo{}, fmt.Errorf("failed to decode image format: %v", err)
	}

	format = strings.ToLower(format)
	switch format {
	case "jpeg":
		return ImageFormatInfo{Format: "jpeg", Extension: ".jpg", MimeType: "image/jpeg"}, nil
	case "png":
		return ImageFormatInfo{Format: "png", Extension: ".png", MimeType: "image/png"}, nil
	case "gif":
		return ImageFormatInfo{Format: "gif", Extension: ".gif", MimeType: "image/gif"}, nil
	case "webp":
		return ImageFormatInfo{Format: "webp", Extension: ".webp", MimeType: "image/webp"}, nil
	default:
		return ImageFormatInfo{}, fmt.Errorf("unsupported image format: %s", format)
	}
}
