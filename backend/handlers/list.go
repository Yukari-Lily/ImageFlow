package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/errors"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"
)

// Global configuration instance
var globalConfig *config.Config

// SetConfig sets the global configuration
func SetConfig(cfg *config.Config) {
	globalConfig = cfg
}

func DebugLog(format string, args ...interface{}) {
	if globalConfig != nil && globalConfig.DebugMode {
		logger.Debug(fmt.Sprintf(format, args...))
	}
}

// ImageInfo represents information about an image
type ImageInfo = utils.ImageInfo

// PaginatedResponse represents a paginated response with images
type PaginatedResponse struct {
	Success    bool        `json:"success"`    // Whether the request was successful
	Images     []ImageInfo `json:"images"`     // Images for current page
	Page       int         `json:"page"`       // Current page number
	Limit      int         `json:"limit"`      // Number of items per page
	TotalPages int         `json:"totalPages"` // Total number of pages
	Total      int         `json:"total"`      // Total number of images
}

// ListImagesHandler returns a handler for listing images.
// Note: authentication is enforced by RequireAPIKey middleware.
func ListImagesHandler(cfg *config.Config) http.HandlerFunc {
	SetConfig(cfg)

	return func(w http.ResponseWriter, r *http.Request) {
		startTime := time.Now()
		var cacheHit bool
		defer func() {
			if cfg.DebugMode {
				logger.Debug("List API latency",
					zap.Duration("duration", time.Since(startTime)),
					zap.Bool("cache_hit", cacheHit))
			}
		}()

		params := parseQueryParams(r)

		if !utils.IsRedisMetadataStore() {
			errors.HandleError(w, errors.ErrInternal, "Redis is required for metadata storage", nil)
			return
		}

		// Cache key excludes page/limit because all filtered entries are cached together
		cacheKey := utils.CachedPageKey{
			Orientation: params.orientation,
			Format:      params.format,
			Tag:         params.tag,
		}

		var allImages []ImageInfo
		if cache, err := utils.GetCachedPage(r.Context(), cacheKey); err == nil {
			cacheHit = true
			allImages = cache.Data
		} else {
			epoch := utils.GetCacheEpoch()
			allImages, err = listImagesFromRedis(r.Context(), params, cfg)
			if err != nil {
				logger.Error("Failed to list images from Redis", zap.Error(err))
				errors.HandleError(w, errors.ErrImageList, "Failed to retrieve image list", err)
				return
			}

			if err := utils.SetCachedPageIfCurrent(r.Context(), cacheKey, allImages, epoch); err != nil {
				if cfg.DebugMode {
					logger.Debug("Failed to cache page results", zap.Error(err))
				}
			}
		}

		total := len(allImages)
		totalPages := int(math.Ceil(float64(total) / float64(params.limit)))

		if params.page > totalPages && totalPages > 0 {
			params.page = totalPages
		}

		startIdx := (params.page - 1) * params.limit
		endIdx := startIdx + params.limit
		if endIdx > total {
			endIdx = total
		}

		var pagedImages []ImageInfo
		if startIdx < total {
			pagedImages = allImages[startIdx:endIdx]
		} else {
			pagedImages = []ImageInfo{}
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)

		response := PaginatedResponse{
			Success:    true,
			Images:     pagedImages,
			Page:       params.page,
			Limit:      params.limit,
			TotalPages: totalPages,
			Total:      total,
		}

		if err := json.NewEncoder(w).Encode(response); err != nil {
			if cfg.DebugMode {
				logger.Debug("Error encoding JSON response", zap.Error(err))
			}
		}
	}
}

// Query parameters structure
type queryParams struct {
	orientation string
	format      string
	tag         string
	page        int
	limit       int
}

// parseQueryParams extracts and validates query parameters
func parseQueryParams(r *http.Request) queryParams {
	orientation := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("orientation")))
	format := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("format")))
	tag := strings.TrimSpace(r.URL.Query().Get("tag"))
	pageStr := r.URL.Query().Get("page")
	limitStr := r.URL.Query().Get("limit")

	switch orientation {
	case "landscape", "portrait":
	default:
		orientation = "all"
	}

	switch format {
	case "original", "webp", "avif", "gif", "all":
	default:
		format = "original"
	}

	page := 1
	limit := 12

	if pageStr != "" {
		if pageVal, err := strconv.Atoi(pageStr); err == nil && pageVal > 0 {
			page = pageVal
		}
	}

	if limitStr != "" {
		if limitVal, err := strconv.Atoi(limitStr); err == nil && limitVal > 0 && limitVal <= 50 {
			limit = limitVal
		}
	}

	return queryParams{
		orientation: orientation,
		format:      format,
		tag:         tag,
		page:        page,
		limit:       limit,
	}
}

type listEntry struct {
	info       ImageInfo
	uploadTime time.Time
}

// buildImageInfo filters an image record by query params and builds its API representation.
func buildImageInfo(id string, data map[string]string, params queryParams, baseURL string, storageType string) (listEntry, bool) {
	if len(data) == 0 {
		return listEntry{}, false
	}

	if params.orientation != "all" && data["orientation"] != params.orientation {
		return listEntry{}, false
	}

	origFormat := strings.ToLower(strings.TrimSpace(data["format"]))
	isGIF := origFormat == "gif"

	// Filter by format: GIFs belong exclusively under "gif" (or "original"/"all");
	// static images belong under "webp"/"avif" (or "original"/"all").
	switch params.format {
	case "gif":
		if !isGIF {
			return listEntry{}, false
		}
	case "webp", "avif":
		if isGIF {
			return listEntry{}, false
		}
	}

	// Parse paths from JSON; keep track of whether the record had a paths object
	hasPathsJSON := strings.TrimSpace(data["paths"]) != ""
	var paths struct {
		Original string `json:"original"`
		WebP     string `json:"webp"`
		AVIF     string `json:"avif"`
	}
	if hasPathsJSON {
		if err := json.Unmarshal([]byte(data["paths"]), &paths); err != nil {
			logger.Warn("Failed to unmarshal paths",
				zap.String("image_id", id),
				zap.Error(err))
			hasPathsJSON = false
		}
	}

	imageInfo := ImageInfo{
		ID:          id,
		FileName:    data["originalName"],
		Orientation: data["orientation"],
		Format:      origFormat,
		StorageType: storageType,
		URLs:        make(map[string]string, 3),
	}

	if tags := data["tags"]; tags != "" {
		for _, tag := range strings.Split(tags, ",") {
			if trimmed := strings.TrimSpace(tag); trimmed != "" {
				imageInfo.Tags = append(imageInfo.Tags, trimmed)
			}
		}
	}

	if w, err := strconv.Atoi(data["width"]); err == nil && w > 0 {
		imageInfo.Width = w
	}
	if h, err := strconv.Atoi(data["height"]); err == nil && h > 0 {
		imageInfo.Height = h
	}
	if expiryStr := data["expiryTime"]; expiryStr != "" {
		if t, err := time.Parse(time.RFC3339, expiryStr); err == nil && !t.IsZero() {
			imageInfo.ExpiryTime = expiryStr
		}
	}

	var uploadTime time.Time
	if uploadStr := data["uploadTime"]; uploadStr != "" {
		if t, err := time.Parse(time.RFC3339, uploadStr); err == nil {
			uploadTime = t
		}
	}

	cleanBaseURL := strings.TrimSuffix(baseURL, "/")
	joinURL := func(rel string) string {
		normalized := strings.TrimPrefix(strings.ReplaceAll(rel, "\\", "/"), "/")
		return fmt.Sprintf("%s/%s", cleanBaseURL, normalized)
	}

	if isGIF {
		gifRel := paths.Original
		if gifRel == "" {
			gifRel = path.Join("gif", id+".gif")
		}
		gifURL := joinURL(gifRel)
		imageInfo.Path = strings.ReplaceAll(gifRel, "\\", "/")
		imageInfo.URLs["original"] = gifURL
		imageInfo.URLs["webp"] = gifURL
		imageInfo.URLs["avif"] = gifURL
		imageInfo.URL = gifURL
	} else {
		origRel := paths.Original
		if origRel == "" {
			ext := origFormat
			if ext == "jpeg" {
				ext = "jpg"
			}
			origRel = path.Join("original", data["orientation"], id+"."+ext)
		}
		origURL := joinURL(origRel)

		// Only guess webp/avif paths for legacy entries missing the paths JSON entirely.
		// If paths JSON is present with empty webp/avif, conversion failed -> fall back to original.
		webpURL := origURL
		if paths.WebP != "" {
			webpURL = joinURL(paths.WebP)
		} else if !hasPathsJSON {
			webpURL = joinURL(path.Join(data["orientation"], "webp", id+".webp"))
		}

		avifURL := origURL
		if paths.AVIF != "" {
			avifURL = joinURL(paths.AVIF)
		} else if !hasPathsJSON {
			avifURL = joinURL(path.Join(data["orientation"], "avif", id+".avif"))
		}

		imageInfo.Path = strings.ReplaceAll(origRel, "\\", "/")
		imageInfo.URLs["original"] = origURL
		imageInfo.URLs["webp"] = webpURL
		imageInfo.URLs["avif"] = avifURL

		if u, ok := imageInfo.URLs[params.format]; ok && u != "" {
			imageInfo.URL = u
		} else {
			imageInfo.URL = origURL
		}

		// Update extension only for converted static formats (webp / avif)
		if (params.format == "webp" || params.format == "avif") && imageInfo.FileName != "" {
			baseName := strings.TrimSuffix(imageInfo.FileName, filepath.Ext(imageInfo.FileName))
			imageInfo.FileName = baseName + "." + params.format
		}
	}

	// Resolve size from Redis metadata; for GIF/all/missing keys fall back to original
	if sizesStr := data["sizes"]; sizesStr != "" {
		var storedSizes map[string]int64
		if err := json.Unmarshal([]byte(sizesStr), &storedSizes); err == nil {
			sizeKey := params.format
			if isGIF || sizeKey == "all" {
				sizeKey = "original"
			}
			if size, exists := storedSizes[sizeKey]; exists && size > 0 {
				imageInfo.Size = size
			} else if origSize, exists := storedSizes["original"]; exists && origSize > 0 {
				imageInfo.Size = origSize
			}
		}
	}

	// Legacy fallback for older metadata entries
	if imageInfo.Size == 0 {
		if sizeStr := data["size"]; sizeStr != "" {
			if size, err := strconv.ParseInt(sizeStr, 10, 64); err == nil && size > 0 {
				imageInfo.Size = size
			}
		}
	}

	return listEntry{info: imageInfo, uploadTime: uploadTime}, true
}

// listImagesFromRedis retrieves images from Redis with optimized pipeline queries
func listImagesFromRedis(ctx context.Context, params queryParams, cfg *config.Config) ([]ImageInfo, error) {
	if !utils.IsRedisMetadataStore() {
		return nil, fmt.Errorf("redis is not enabled")
	}

	var imageIDs []string
	var err error

	if params.tag != "" {
		imageIDs, err = utils.RedisClient.SMembers(ctx, utils.RedisPrefix+"tag:"+params.tag).Result()
	} else {
		imageIDs, err = utils.RedisClient.ZRevRange(ctx, utils.RedisPrefix+"images", 0, -1).Result()
	}
	if err != nil {
		return nil, fmt.Errorf("failed to get image IDs: %v", err)
	}

	if len(imageIDs) == 0 {
		return []ImageInfo{}, nil
	}

	pipe := utils.RedisClient.Pipeline()
	metadataCommands := make(map[string]*redis.MapStringStringCmd, len(imageIDs))
	for _, id := range imageIDs {
		metadataCommands[id] = pipe.HGetAll(ctx, utils.RedisPrefix+"metadata:"+id)
	}

	if _, err = pipe.Exec(ctx); err != nil {
		return nil, fmt.Errorf("failed to get metadata: %v", err)
	}

	baseURL := cfg.GetBaseURL()
	storageType := string(cfg.StorageType)
	entries := make([]listEntry, 0, len(imageIDs))

	for _, id := range imageIDs {
		data, err := metadataCommands[id].Result()
		if err != nil || len(data) == 0 {
			continue
		}
		if entry, ok := buildImageInfo(id, data, params, baseURL, storageType); ok {
			entries = append(entries, entry)
		}
	}

	// Sort newest-first by uploadTime, breaking ties by ID descending
	sort.Slice(entries, func(i, j int) bool {
		if !entries[i].uploadTime.Equal(entries[j].uploadTime) {
			return entries[i].uploadTime.After(entries[j].uploadTime)
		}
		return entries[i].info.ID > entries[j].info.ID
	})

	images := make([]ImageInfo, len(entries))
	for i, e := range entries {
		images[i] = e.info
	}

	return images, nil
}
