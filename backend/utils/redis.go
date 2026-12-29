package utils

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"
)

const RedisPrefix = "imageflow:local:"

var (
	// RedisClient is the global Redis client instance.
	RedisClient *redis.Client
	// PageCacheExpiration is the TTL for cached image lists.
	PageCacheExpiration = 5 * time.Minute
	pageCacheMutex      sync.RWMutex
	cacheEpoch          uint64
)

// GetCacheEpoch returns the current cache invalidation generation.
func GetCacheEpoch() uint64 {
	pageCacheMutex.RLock()
	defer pageCacheMutex.RUnlock()
	return cacheEpoch
}

// ImageInfo represents an image item returned by /api/images.
type ImageInfo struct {
	ID          string            `json:"id"`
	FileName    string            `json:"filename"`
	URL         string            `json:"url"`
	URLs        map[string]string `json:"urls"`
	Orientation string            `json:"orientation"`
	Format      string            `json:"format"`
	Size        int64             `json:"size"`
	Path        string            `json:"path"`
	StorageType string            `json:"storageType"`
	Tags        []string          `json:"tags"`
	Width       int               `json:"width,omitempty"`
	Height      int               `json:"height,omitempty"`
}

// CachedPageKey uniquely identifies a filtered (unpaginated) list cache entry.
type CachedPageKey struct {
	Orientation string `json:"orientation"`
	Format      string `json:"format"`
	Tag         string `json:"tag"`
}

// PageCache wraps cached list data with an expiration timestamp.
type PageCache struct {
	Data      []ImageInfo `json:"data"`
	ExpiresAt time.Time   `json:"expires_at"`
}

func (k CachedPageKey) String() string {
	return fmt.Sprintf("%s:%s:%s", k.Orientation, k.Format, k.Tag)
}

// GetCachedPage retrieves cached list data if present and unexpired.
func GetCachedPage(ctx context.Context, key CachedPageKey) (*PageCache, error) {
	pageCacheMutex.RLock()
	defer pageCacheMutex.RUnlock()

	if RedisClient == nil {
		return nil, fmt.Errorf("redis not initialized")
	}

	cacheKey := RedisPrefix + "page_cache:" + key.String()
	data, err := RedisClient.Get(ctx, cacheKey).Bytes()
	if err == nil {
		var cache PageCache
		if err := json.Unmarshal(data, &cache); err == nil && time.Now().Before(cache.ExpiresAt) {
			return &cache, nil
		}
	}
	return nil, fmt.Errorf("cache miss")
}

// SetCachedPageIfCurrent writes cache only if no ClearPageCache occurred since expectedEpoch.
func SetCachedPageIfCurrent(ctx context.Context, key CachedPageKey, data []ImageInfo, expectedEpoch uint64) error {
	pageCacheMutex.Lock()
	defer pageCacheMutex.Unlock()

	if expectedEpoch != cacheEpoch {
		return nil
	}
	if RedisClient == nil {
		return fmt.Errorf("redis not initialized")
	}

	cache := PageCache{
		Data:      data,
		ExpiresAt: time.Now().Add(PageCacheExpiration),
	}

	cacheData, err := json.Marshal(cache)
	if err != nil {
		return err
	}

	cacheKey := RedisPrefix + "page_cache:" + key.String()
	return RedisClient.Set(ctx, cacheKey, cacheData, PageCacheExpiration).Err()
}

func scanKeys(ctx context.Context, pattern string) ([]string, error) {
	var allKeys []string
	var cursor uint64
	for {
		keys, nextCursor, err := RedisClient.Scan(ctx, cursor, pattern, 200).Result()
		if err != nil {
			return nil, err
		}
		allKeys = append(allKeys, keys...)
		cursor = nextCursor
		if cursor == 0 {
			break
		}
	}
	return allKeys, nil
}

// ClearPageCache deletes all cached list entries and bumps cacheEpoch.
func ClearPageCache(ctx context.Context) error {
	pageCacheMutex.Lock()
	cacheEpoch++
	pageCacheMutex.Unlock()

	if RedisClient == nil {
		return nil
	}

	keys, err := scanKeys(ctx, RedisPrefix+"page_cache:*")
	if err != nil {
		return err
	}

	for i := 0; i < len(keys); i += 200 {
		end := i + 200
		if end > len(keys) {
			end = len(keys)
		}
		if err := RedisClient.Del(ctx, keys[i:end]...).Err(); err != nil {
			return err
		}
	}
	return nil
}

// InitRedisClient initializes and verifies the Redis connection.
func InitRedisClient(cfg *config.Config) error {
	RedisClient = redis.NewClient(&redis.Options{
		Addr:     fmt.Sprintf("%s:%s", cfg.RedisHost, cfg.RedisPort),
		Password: cfg.RedisPassword,
		DB:       cfg.RedisDB,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := RedisClient.Ping(ctx).Err(); err != nil {
		logger.Error("Failed to connect to Redis", zap.Error(err))
		return err
	}

	if err := ClearPageCache(ctx); err != nil {
		logger.Warn("Failed to clear page cache", zap.Error(err))
	}

	logger.Info("Connected to Redis",
		zap.String("host", cfg.RedisHost),
		zap.String("port", cfg.RedisPort),
		zap.String("prefix", RedisPrefix))
	return nil
}

// RedisMetadataStore stores image metadata and tag indexes in Redis.
type RedisMetadataStore struct {
	prefix string
}

// NewRedisMetadataStore creates a new RedisMetadataStore using RedisPrefix.
func NewRedisMetadataStore() *RedisMetadataStore {
	return &RedisMetadataStore{prefix: RedisPrefix + "metadata:"}
}

func (rms *RedisMetadataStore) SaveMetadata(ctx context.Context, metadata *ImageMetadata) error {
	if RedisClient == nil {
		return fmt.Errorf("redis not initialized")
	}

	pathsJSON, err := json.Marshal(metadata.Paths)
	if err != nil {
		return fmt.Errorf("failed to marshal paths: %v", err)
	}

	sizesJSON, err := json.Marshal(metadata.Sizes)
	if err != nil {
		return fmt.Errorf("failed to marshal sizes: %v", err)
	}

	pipe := RedisClient.Pipeline()
	key := rms.prefix + metadata.ID
	fields := map[string]interface{}{
		"id":           metadata.ID,
		"originalName": metadata.OriginalName,
		"uploadTime":   metadata.UploadTime.Format(time.RFC3339),
		"format":       metadata.Format,
		"orientation":  metadata.Orientation,
		"tags":         strings.Join(metadata.Tags, ","),
		"paths":        string(pathsJSON),
		"sizes":        string(sizesJSON),
	}
	if metadata.Width > 0 {
		fields["width"] = metadata.Width
	}
	if metadata.Height > 0 {
		fields["height"] = metadata.Height
	}
	pipe.HSet(ctx, key, fields)

	pipe.ZAdd(ctx, RedisPrefix+"images", redis.Z{
		Score:  float64(metadata.UploadTime.UnixNano()),
		Member: metadata.ID,
	})

	if len(metadata.Tags) > 0 {
		tagsInterface := make([]interface{}, len(metadata.Tags))
		for i, tag := range metadata.Tags {
			pipe.SAdd(ctx, RedisPrefix+"tag:"+tag, metadata.ID)
			tagsInterface[i] = tag
		}
		pipe.SAdd(ctx, RedisPrefix+"all_tags", tagsInterface...)
	}

	if _, err := pipe.Exec(ctx); err != nil {
		return fmt.Errorf("failed to save metadata to Redis: %v", err)
	}

	if err := ClearPageCache(ctx); err != nil {
		logger.Warn("Failed to clear page cache", zap.Error(err))
	}
	return nil
}

func (rms *RedisMetadataStore) GetMetadata(ctx context.Context, id string) (*ImageMetadata, error) {
	if RedisClient == nil {
		return nil, fmt.Errorf("redis not initialized")
	}

	data, err := RedisClient.HGetAll(ctx, rms.prefix+id).Result()
	if err != nil {
		return nil, fmt.Errorf("failed to get metadata from Redis: %v", err)
	}
	if len(data) == 0 {
		return nil, fmt.Errorf("metadata not found for ID: %s", id)
	}

	metadata := &ImageMetadata{
		ID:           data["id"],
		OriginalName: data["originalName"],
		Format:       data["format"],
		Orientation:  data["orientation"],
	}

	if uploadTime, err := time.Parse(time.RFC3339, data["uploadTime"]); err == nil {
		metadata.UploadTime = uploadTime
	}
	if w, err := strconv.Atoi(data["width"]); err == nil && w > 0 {
		metadata.Width = w
	}
	if h, err := strconv.Atoi(data["height"]); err == nil && h > 0 {
		metadata.Height = h
	}
	if tags := data["tags"]; tags != "" {
		for _, tag := range strings.Split(tags, ",") {
			if trimmed := strings.TrimSpace(tag); trimmed != "" {
				metadata.Tags = append(metadata.Tags, trimmed)
			}
		}
	}
	if paths := data["paths"]; paths != "" {
		_ = json.Unmarshal([]byte(paths), &metadata.Paths)
	}
	if sizes := data["sizes"]; sizes != "" {
		metadata.Sizes = make(map[string]int64)
		_ = json.Unmarshal([]byte(sizes), &metadata.Sizes)
	}

	return metadata, nil
}

func (rms *RedisMetadataStore) DeleteMetadata(ctx context.Context, id string) error {
	metadata, err := rms.GetMetadata(ctx, id)
	if err != nil {
		return fmt.Errorf("failed to get metadata for deletion: %v", err)
	}

	for _, tag := range metadata.Tags {
		tagKey := RedisPrefix + "tag:" + tag
		if err := RedisClient.SRem(ctx, tagKey, id).Err(); err != nil {
			logger.Warn("Failed to remove from tag index",
				zap.String("tag", tag),
				zap.String("id", id),
				zap.Error(err))
			continue
		}
		if count, err := RedisClient.SCard(ctx, tagKey).Result(); err == nil && count == 0 {
			_ = RedisClient.SRem(ctx, RedisPrefix+"all_tags", tag).Err()
		}
	}

	_ = RedisClient.ZRem(ctx, RedisPrefix+"images", id).Err()
	if err := RedisClient.Del(ctx, rms.prefix+id).Err(); err != nil {
		return fmt.Errorf("failed to delete metadata from Redis: %v", err)
	}
	return nil
}

// GetAllUniqueTags retrieves all unique tags from Redis.
func GetAllUniqueTags(ctx context.Context) ([]string, error) {
	if RedisClient == nil {
		return nil, fmt.Errorf("redis not initialized")
	}
	return RedisClient.SMembers(ctx, RedisPrefix+"all_tags").Result()
}
