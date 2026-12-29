package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"mime/multipart"
	"net/http"
	"path"
	"strconv"
	"strings"
	"sync"
	"time"

	_ "github.com/gen2brain/avif"
	_ "golang.org/x/image/webp"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/errors"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"go.uber.org/zap"
)

// UploadResult represents the result of an image upload
type UploadResult struct {
	ID          string            `json:"id,omitempty"`
	Filename    string            `json:"filename"`
	Status      string            `json:"status"`
	Message     string            `json:"message"`
	Orientation string            `json:"orientation,omitempty"`
	Format      string            `json:"format,omitempty"`
	Width       int               `json:"width,omitempty"`
	Height      int               `json:"height,omitempty"`
	URLs        map[string]string `json:"urls,omitempty"`
	ExpiryTime  string            `json:"expiryTime,omitempty"`
	Tags        []string          `json:"tags,omitempty"`
}

// getPublicURL constructs a public-facing URL for accessing an image
func getPublicURL(key string, cfg *config.Config) string {
	normalized := strings.TrimPrefix(strings.ReplaceAll(key, "\\", "/"), "/")
	if cfg.StorageType == config.StorageTypeLocal {
		return fmt.Sprintf("/images/%s", normalized)
	}
	if cfg.CustomDomain != "" {
		return fmt.Sprintf("%s/%s", strings.TrimSuffix(cfg.CustomDomain, "/"), normalized)
	}
	endpoint := strings.TrimSuffix(cfg.S3Endpoint, "/")
	return fmt.Sprintf("%s/%s/%s", endpoint, cfg.S3Bucket, normalized)
}

// determineImageOrientation classifies an image as landscape or portrait.
// Square images are grouped with portrait.
func determineImageOrientation(img image.Config) string {
	if img.Width > img.Height {
		return "landscape"
	}
	return "portrait"
}

func generateImageID() string {
	timestamp := time.Now().Format("20060102_150405")
	var b [4]byte
	if _, err := rand.Read(b[:]); err == nil {
		return fmt.Sprintf("%s_%s", timestamp, hex.EncodeToString(b[:]))
	}
	return fmt.Sprintf("%s_%d", timestamp, time.Now().UnixNano())
}

func parseUniqueTags(raw string) []string {
	if raw == "" {
		return nil
	}
	seen := make(map[string]struct{})
	var tags []string
	for _, part := range strings.Split(raw, ",") {
		t := strings.TrimSpace(part)
		if t == "" {
			continue
		}
		if _, exists := seen[t]; exists {
			continue
		}
		seen[t] = struct{}{}
		tags = append(tags, t)
	}
	return tags
}

const (
	// Reject extreme image dimensions to guard libvips against decompression bombs.
	maxImageDimension = 20000
	maxImagePixels    = int64(100_000_000) // 100 MP
)

func isWithinImageLimits(width, height int) bool {
	if width <= 0 || height <= 0 {
		return false
	}
	if width > maxImageDimension || height > maxImageDimension {
		return false
	}
	return int64(width)*int64(height) <= maxImagePixels
}

func maxUploadConcurrency(cfg *config.Config) int {
	n := cfg.WorkerPoolSize
	if n < 1 {
		return 1
	}
	if n > 4 {
		return 4
	}
	return n
}

// processImage handles the processing of a single image file
func processImage(ctx *uploadContext, fileHeader *multipart.FileHeader) UploadResult {
	file, err := fileHeader.Open()
	if err != nil {
		logger.Error("打开上传文件失败",
			zap.String("filename", fileHeader.Filename),
			zap.Error(err))
		return UploadResult{
			Filename: fileHeader.Filename,
			Status:   "error",
			Message:  "打开文件失败",
		}
	}
	defer file.Close()

	// Read entire file reliably (io.ReadAll avoids partial Read bugs)
	data, err := io.ReadAll(file)
	if err != nil {
		return UploadResult{
			Filename: fileHeader.Filename,
			Status:   "error",
			Message:  fmt.Sprintf("Error reading file: %v", err),
		}
	}
	if len(data) == 0 {
		return UploadResult{
			Filename: fileHeader.Filename,
			Status:   "error",
			Message:  "Empty file uploaded",
		}
	}

	// Read image dimensions and orientation from full buffer
	img, _, err := decodeImageConfig(data)
	if err != nil || !isWithinImageLimits(img.Width, img.Height) {
		msg := fmt.Sprintf("Error reading image configuration: %v", err)
		if err == nil {
			msg = fmt.Sprintf("Image dimensions exceed safety limit (%dx%d)", img.Width, img.Height)
		}
		return UploadResult{
			Filename: fileHeader.Filename,
			Status:   "error",
			Message:  msg,
		}
	}
	orientation := determineImageOrientation(img)

	// Detect image format
	imgFormat, err := utils.DetectImageFormat(data)
	if err != nil {
		return UploadResult{
			Filename: fileHeader.Filename,
			Status:   "error",
			Message:  fmt.Sprintf("Error detecting image format: %v", err),
		}
	}

	// Generate collision-free, timestamp-prefixed image ID
	imageID := generateImageID()

	var originalKey string
	if imgFormat.Format == "gif" {
		originalKey = path.Join("gif", imageID+imgFormat.Extension)
	} else {
		originalKey = path.Join("original", orientation, imageID+imgFormat.Extension)
	}

	if err := utils.Storage.Store(ctx.r.Context(), originalKey, data); err != nil {
		return UploadResult{
			Filename: fileHeader.Filename,
			Status:   "error",
			Message:  fmt.Sprintf("Error storing original file: %v", err),
		}
	}
	logger.Info("Original image stored",
		zap.String("key", originalKey),
		zap.String("filename", fileHeader.Filename),
		zap.String("format", imgFormat.Format),
		zap.Int("width", img.Width),
		zap.Int("height", img.Height),
		zap.Int("size", len(data)))

	originalSize := int64(len(data))
	var webpSize, avifSize int64
	var webpKey, avifKey, webpURL, avifURL string
	var wg sync.WaitGroup

	if imgFormat.Format != "gif" {
		// WebP conversion
		wg.Add(1)
		go func() {
			defer wg.Done()
			webpData, err := utils.ConvertToWebPWithBimg(data, ctx.cfg)
			if err != nil {
				logger.Error("WebP conversion failed",
					zap.String("filename", fileHeader.Filename),
					zap.Error(err))
				return
			}

			key := path.Join(orientation, "webp", imageID+".webp")
			if err := utils.Storage.Store(ctx.r.Context(), key, webpData); err != nil {
				logger.Error("Failed to store WebP image",
					zap.String("key", key),
					zap.Error(err))
				return
			}

			webpKey = key
			webpURL = getPublicURL(key, ctx.cfg)
			webpSize = int64(len(webpData))
			logger.Info("WebP conversion completed",
				zap.String("key", key),
				zap.Int64("size", webpSize))
		}()

		// AVIF conversion
		wg.Add(1)
		go func() {
			defer wg.Done()
			avifData, err := utils.ConvertToAVIFWithBimg(data, ctx.cfg)
			if err != nil {
				logger.Error("AVIF conversion failed",
					zap.String("filename", fileHeader.Filename),
					zap.Error(err))
				return
			}

			key := path.Join(orientation, "avif", imageID+".avif")
			if err := utils.Storage.Store(ctx.r.Context(), key, avifData); err != nil {
				logger.Error("Failed to store AVIF image",
					zap.String("key", key),
					zap.Error(err))
				return
			}

			avifKey = key
			avifURL = getPublicURL(key, ctx.cfg)
			avifSize = int64(len(avifData))
			logger.Info("AVIF conversion completed",
				zap.String("key", key),
				zap.Int64("size", avifSize))
		}()

		wg.Wait()
	} else {
		logger.Info("Skipping conversions for GIF image",
			zap.String("filename", fileHeader.Filename))
		webpSize = originalSize
		avifSize = originalSize
	}

	originalURL := getPublicURL(originalKey, ctx.cfg)
	if webpURL == "" {
		webpURL = originalURL
	}
	if avifURL == "" {
		avifURL = originalURL
	}

	var expiryTimeStr string
	if !ctx.expiryTime.IsZero() {
		expiryTimeStr = ctx.expiryTime.Format(time.RFC3339)
	}

	metadata := &utils.ImageMetadata{
		ID:           imageID,
		OriginalName: fileHeader.Filename,
		UploadTime:   time.Now(),
		Format:       imgFormat.Format,
		Orientation:  orientation,
		Tags:         ctx.tags,
		Width:        img.Width,
		Height:       img.Height,
		Sizes:        make(map[string]int64),
	}

	if !ctx.expiryTime.IsZero() {
		metadata.ExpiryTime = ctx.expiryTime
	}

	metadata.Paths.Original = originalKey
	if webpKey != "" {
		metadata.Paths.WebP = webpKey
	}
	if avifKey != "" {
		metadata.Paths.AVIF = avifKey
	}

	metadata.Sizes["original"] = originalSize
	if webpSize > 0 {
		metadata.Sizes["webp"] = webpSize
	} else {
		metadata.Sizes["webp"] = originalSize
	}
	if avifSize > 0 {
		metadata.Sizes["avif"] = avifSize
	} else {
		metadata.Sizes["avif"] = originalSize
	}

	if err := utils.MetadataManager.SaveMetadata(ctx.r.Context(), metadata); err != nil {
		logger.Error("Failed to save metadata; rolling back stored files",
			zap.String("image_id", imageID),
			zap.Error(err))
		_ = utils.Storage.Delete(ctx.r.Context(), originalKey)
		if webpKey != "" {
			_ = utils.Storage.Delete(ctx.r.Context(), webpKey)
		}
		if avifKey != "" {
			_ = utils.Storage.Delete(ctx.r.Context(), avifKey)
		}
		return UploadResult{
			Filename: fileHeader.Filename,
			Status:   "error",
			Message:  "Failed to save image metadata",
		}
	}

	return UploadResult{
		ID:          imageID,
		Filename:    fileHeader.Filename,
		Status:      "success",
		Message:     "File uploaded and converted successfully",
		Orientation: orientation,
		Format:      imgFormat.Format,
		Width:       img.Width,
		Height:      img.Height,
		ExpiryTime:  expiryTimeStr,
		Tags:        ctx.tags,
		URLs: map[string]string{
			"original": originalURL,
			"webp":     webpURL,
			"avif":     avifURL,
		},
	}
}

func decodeImageConfig(data []byte) (image.Config, string, error) {
	return image.DecodeConfig(utils.NewByteReadSeeker(data))
}

type uploadContext struct {
	r          *http.Request
	expiryTime time.Time
	tags       []string
	cfg        *config.Config
}

// UploadHandler handles image uploads, converting them to multiple formats
func UploadHandler(cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusMethodNotAllowed)
			_ = json.NewEncoder(w).Encode(errors.NewError(errors.ErrInvalidParam, "方法不允许", nil))
			return
		}

		// Bound total request body size to avoid disk/memory exhaustion
		maxBytes := int64(cfg.MaxUploadSizeMB) << 20
		if maxBytes <= 0 {
			maxBytes = 200 << 20
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxBytes)

		if err := r.ParseMultipartForm(32 << 20); err != nil {
			logger.Error("解析表单失败", zap.Error(err))
			errors.HandleError(w, errors.ErrInvalidParam, "解析表单失败（请检查文件大小限制）", nil)
			return
		}

		files := r.MultipartForm.File["images[]"]
		if len(files) == 0 {
			errors.HandleError(w, errors.ErrInvalidParam, "未上传文件", nil)
			return
		}

		if len(files) > cfg.MaxUploadCount {
			errors.HandleError(w, errors.ErrInvalidParam,
				fmt.Sprintf("上传文件数量超过限制，最多允许上传 %d 个文件", cfg.MaxUploadCount),
				nil)
			return
		}

		expiryMinutes := 0
		if expiryParam := r.FormValue("expiryMinutes"); expiryParam != "" {
			if minutes, err := strconv.Atoi(expiryParam); err == nil && minutes >= 0 {
				expiryMinutes = minutes
			} else {
				logger.Warn("无效的过期时间参数",
					zap.String("expiry_minutes", expiryParam),
					zap.Int("default_value", expiryMinutes))
			}
		}

		var expiryTime time.Time
		if expiryMinutes > 0 {
			expiryTime = time.Now().Add(time.Duration(expiryMinutes) * time.Minute)
		}

		tags := parseUniqueTags(r.FormValue("tags"))

		ctx := &uploadContext{
			r:          r,
			expiryTime: expiryTime,
			tags:       tags,
			cfg:        cfg,
		}

		// Bound concurrent file reads/conversions to keep peak memory predictable
		sem := make(chan struct{}, maxUploadConcurrency(cfg))
		resultsChan := make(chan UploadResult, len(files))
		var wg sync.WaitGroup

		for _, fileHeader := range files {
			wg.Add(1)
			go func(fh *multipart.FileHeader) {
				defer wg.Done()
				sem <- struct{}{}
				defer func() { <-sem }()
				resultsChan <- processImage(ctx, fh)
			}(fileHeader)
		}

		go func() {
			wg.Wait()
			close(resultsChan)
		}()

		results := make([]UploadResult, 0, len(files))
		for result := range resultsChan {
			results = append(results, result)
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		if err := json.NewEncoder(w).Encode(map[string]interface{}{
			"results": results,
		}); err != nil {
			logger.Error("编码响应失败", zap.Error(err))
		}
	}
}
