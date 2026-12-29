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

// ImageInfo aliases utils.ImageInfo for the list API response.
type ImageInfo = utils.ImageInfo

// PaginatedResponse represents a paginated response with images.
type PaginatedResponse struct {
	Success    bool        `json:"success"`
	Images     []ImageInfo `json:"images"`
	Page       int         `json:"page"`
	Limit      int         `json:"limit"`
	TotalPages int         `json:"totalPages"`
	Total      int         `json:"total"`
}

// ListImagesHandler returns a filtered, paginated list of images from Redis.
func ListImagesHandler() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		params := parseQueryParams(r)

		cacheKey := utils.CachedPageKey{
			Orientation: params.orientation,
			Format:      params.format,
			Tag:         params.tag,
		}

		var allImages []ImageInfo
		if cache, err := utils.GetCachedPage(r.Context(), cacheKey); err == nil {
			allImages = cache.Data
		} else {
			epoch := utils.GetCacheEpoch()
			allImages, err = listImagesFromRedis(r.Context(), params)
			if err != nil {
				logger.Error("Failed to list images from Redis", zap.Error(err))
				errors.HandleError(w, errors.ErrImageList, "Failed to retrieve image list", err)
				return
			}
			_ = utils.SetCachedPageIfCurrent(r.Context(), cacheKey, allImages, epoch)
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

		pagedImages := []ImageInfo{}
		if startIdx < total {
			pagedImages = allImages[startIdx:endIdx]
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(PaginatedResponse{
			Success:    true,
			Images:     pagedImages,
			Page:       params.page,
			Limit:      params.limit,
			TotalPages: totalPages,
			Total:      total,
		})
	}
}

type queryParams struct {
	orientation string
	format      string
	tag         string
	page        int
	limit       int
}

func parseQueryParams(r *http.Request) queryParams {
	orientation := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("orientation")))
	format := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("format")))
	tag := strings.TrimSpace(r.URL.Query().Get("tag"))

	switch orientation {
	case "landscape", "portrait":
	default:
		orientation = "all"
	}

	switch format {
	case "original", "webp", "gif", "all":
	default:
		format = "original"
	}

	page := 1
	if v, err := strconv.Atoi(r.URL.Query().Get("page")); err == nil && v > 0 {
		page = v
	}

	limit := 12
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 && v <= 50 {
		limit = v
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

func buildImageInfo(id string, data map[string]string, params queryParams) (listEntry, bool) {
	if len(data) == 0 {
		return listEntry{}, false
	}
	if params.orientation != "all" && data["orientation"] != params.orientation {
		return listEntry{}, false
	}

	origFormat := strings.ToLower(strings.TrimSpace(data["format"]))
	isGIF := origFormat == "gif"

	switch params.format {
	case "gif":
		if !isGIF {
			return listEntry{}, false
		}
	case "webp":
		if isGIF {
			return listEntry{}, false
		}
	}

	hasPathsJSON := strings.TrimSpace(data["paths"]) != ""
	var paths struct {
		Original string `json:"original"`
		WebP     string `json:"webp"`
	}
	if hasPathsJSON {
		if err := json.Unmarshal([]byte(data["paths"]), &paths); err != nil {
			logger.Warn("Failed to unmarshal paths", zap.String("image_id", id), zap.Error(err))
			hasPathsJSON = false
		}
	}

	imageInfo := ImageInfo{
		ID:          id,
		FileName:    data["originalName"],
		Orientation: data["orientation"],
		Format:      origFormat,
		StorageType: config.StorageTypeName,
		URLs:        make(map[string]string, 2),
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

	var uploadTime time.Time
	if uploadStr := data["uploadTime"]; uploadStr != "" {
		if t, err := time.Parse(time.RFC3339, uploadStr); err == nil {
			uploadTime = t
		}
	}

	joinURL := func(rel string) string {
		return "/images/" + strings.TrimPrefix(strings.ReplaceAll(rel, "\\", "/"), "/")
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

		// Only infer webp path for legacy entries missing the paths object altogether.
		webpURL := origURL
		if paths.WebP != "" {
			webpURL = joinURL(paths.WebP)
		} else if !hasPathsJSON {
			webpURL = joinURL(path.Join(data["orientation"], "webp", id+".webp"))
		}

		imageInfo.Path = strings.ReplaceAll(origRel, "\\", "/")
		imageInfo.URLs["original"] = origURL
		imageInfo.URLs["webp"] = webpURL

		if u, ok := imageInfo.URLs[params.format]; ok && u != "" {
			imageInfo.URL = u
		} else {
			imageInfo.URL = origURL
		}

		if params.format == "webp" && imageInfo.FileName != "" {
			baseName := strings.TrimSuffix(imageInfo.FileName, filepath.Ext(imageInfo.FileName))
			imageInfo.FileName = baseName + ".webp"
		}
	}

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
	if imageInfo.Size == 0 {
		if size, err := strconv.ParseInt(data["size"], 10, 64); err == nil && size > 0 {
			imageInfo.Size = size
		}
	}

	return listEntry{info: imageInfo, uploadTime: uploadTime}, true
}

func listImagesFromRedis(ctx context.Context, params queryParams) ([]ImageInfo, error) {
	if utils.RedisClient == nil {
		return nil, fmt.Errorf("redis is not initialized")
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

	entries := make([]listEntry, 0, len(imageIDs))
	for _, id := range imageIDs {
		data, err := metadataCommands[id].Result()
		if err != nil || len(data) == 0 {
			continue
		}
		if entry, ok := buildImageInfo(id, data, params); ok {
			entries = append(entries, entry)
		}
	}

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
