package handlers

import (
	"bytes"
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
	"strings"
	"sync"
	"time"

	_ "golang.org/x/image/webp"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/errors"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"go.uber.org/zap"
)

const (
	// Reject extreme image dimensions to guard libvips against decompression bombs.
	maxImageDimension = 20000
	maxImagePixels    = int64(100_000_000) // 100 MP
)

// UploadResult represents the result of uploading a single file.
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
	Tags        []string          `json:"tags,omitempty"`
}

func getPublicURL(key string) string {
	normalized := strings.TrimPrefix(strings.ReplaceAll(key, "\\", "/"), "/")
	return fmt.Sprintf("/images/%s", normalized)
}

func determineImageOrientation(img image.Config) string {
	if img.Width > img.Height {
		return "landscape"
	}
	return "portrait"
}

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

type uploadContext struct {
	r    *http.Request
	tags []string
	cfg  *config.Config
}

func processImage(ctx *uploadContext, fileHeader *multipart.FileHeader) UploadResult {
	file, err := fileHeader.Open()
	if err != nil {
		logger.Error("打开上传文件失败", zap.String("filename", fileHeader.Filename), zap.Error(err))
		return UploadResult{Filename: fileHeader.Filename, Status: "error", Message: "打开文件失败"}
	}
	defer file.Close()

	data, err := io.ReadAll(file)
	if err != nil {
		return UploadResult{Filename: fileHeader.Filename, Status: "error", Message: fmt.Sprintf("Error reading file: %v", err)}
	}
	if len(data) == 0 {
		return UploadResult{Filename: fileHeader.Filename, Status: "error", Message: "Empty file uploaded"}
	}

	img, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || !isWithinImageLimits(img.Width, img.Height) {
		msg := fmt.Sprintf("Error reading image configuration: %v", err)
		if err == nil {
			msg = fmt.Sprintf("Image dimensions exceed safety limit (%dx%d)", img.Width, img.Height)
		}
		return UploadResult{Filename: fileHeader.Filename, Status: "error", Message: msg}
	}
	orientation := determineImageOrientation(img)

	imgFormat, err := utils.DetectImageFormat(data)
	if err != nil {
		return UploadResult{Filename: fileHeader.Filename, Status: "error", Message: fmt.Sprintf("Error detecting image format: %v", err)}
	}

	imageID := generateImageID()
	var originalKey string
	if imgFormat.Format == "gif" {
		originalKey = path.Join("gif", imageID+imgFormat.Extension)
	} else {
		originalKey = path.Join("original", orientation, imageID+imgFormat.Extension)
	}

	if err := utils.Storage.Store(ctx.r.Context(), originalKey, data); err != nil {
		return UploadResult{Filename: fileHeader.Filename, Status: "error", Message: fmt.Sprintf("Error storing original file: %v", err)}
	}

	originalSize := int64(len(data))
	webpSize := originalSize
	var webpKey, webpURL string

	if imgFormat.Format != "gif" {
		if webpData, convErr := utils.ConvertToWebPWithBimg(data, ctx.cfg); convErr != nil {
			logger.Error("WebP conversion failed", zap.String("filename", fileHeader.Filename), zap.Error(convErr))
		} else {
			key := path.Join(orientation, "webp", imageID+".webp")
			if storeErr := utils.Storage.Store(ctx.r.Context(), key, webpData); storeErr != nil {
				logger.Error("Failed to store WebP image", zap.String("key", key), zap.Error(storeErr))
			} else {
				webpKey = key
				webpURL = getPublicURL(key)
				webpSize = int64(len(webpData))
			}
		}
	}

	originalURL := getPublicURL(originalKey)
	if webpURL == "" {
		webpURL = originalURL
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
		Sizes: map[string]int64{
			"original": originalSize,
			"webp":     webpSize,
		},
	}
	metadata.Paths.Original = originalKey
	metadata.Paths.WebP = webpKey

	if err := utils.MetadataManager.SaveMetadata(ctx.r.Context(), metadata); err != nil {
		logger.Error("Failed to save metadata; rolling back stored files",
			zap.String("image_id", imageID),
			zap.Error(err))
		_ = utils.Storage.Delete(ctx.r.Context(), originalKey)
		if webpKey != "" {
			_ = utils.Storage.Delete(ctx.r.Context(), webpKey)
		}
		return UploadResult{Filename: fileHeader.Filename, Status: "error", Message: "Failed to save image metadata"}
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
		Tags:        ctx.tags,
		URLs: map[string]string{
			"original": originalURL,
			"webp":     webpURL,
		},
	}
}

// UploadHandler handles multi-image uploads with WebP conversion for static images.
func UploadHandler(cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusMethodNotAllowed)
			_ = json.NewEncoder(w).Encode(errors.NewError(errors.ErrInvalidParam, "方法不允许", nil))
			return
		}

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
				fmt.Sprintf("上传文件数量超过限制，最多允许上传 %d 个文件", cfg.MaxUploadCount), nil)
			return
		}

		ctx := &uploadContext{
			r:    r,
			tags: parseUniqueTags(r.FormValue("tags")),
			cfg:  cfg,
		}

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
		if err := json.NewEncoder(w).Encode(map[string]interface{}{"results": results}); err != nil {
			logger.Error("编码响应失败", zap.Error(err))
		}
	}
}
