package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/errors"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"go.uber.org/zap"
)

var validImageIDPattern = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,128}$`)

// isValidImageID prevents path traversal and glob injection on delete requests.
func isValidImageID(id string) bool {
	return validImageIDPattern.MatchString(id)
}

// DeleteRequest represents the request body for deleting an image.
type DeleteRequest struct {
	ID string `json:"id"`
}

// DeleteResponse represents the response after deleting an image.
type DeleteResponse struct {
	Success bool   `json:"success"`
	Message string `json:"message"`
}

// DeleteImageHandler deletes all stored variants of an image and cleans up Redis metadata.
func DeleteImageHandler(cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusMethodNotAllowed)
			_ = json.NewEncoder(w).Encode(errors.NewError(errors.ErrInvalidParam, "Method not allowed", nil))
			return
		}

		var req DeleteRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			errors.HandleError(w, errors.ErrInvalidParam, "Invalid request body", nil)
			logger.Warn("Failed to decode request body", zap.Error(err))
			return
		}

		req.ID = strings.TrimSpace(req.ID)
		if !isValidImageID(req.ID) {
			errors.HandleError(w, errors.ErrInvalidParam, "Invalid image ID", nil)
			logger.Warn("Rejected invalid image ID", zap.String("image_id", req.ID))
			return
		}

		logger.Info("Processing delete request", zap.String("image_id", req.ID))
		success, message := deleteLocalImages(req.ID, cfg.ImageBasePath)

		redisStore := utils.NewRedisMetadataStore()
		if success {
			if err := redisStore.DeleteMetadata(r.Context(), req.ID); err != nil {
				logger.Warn("Failed to delete Redis metadata",
					zap.String("image_id", req.ID),
					zap.Error(err))
				message = message + " (warning: failed to remove metadata)"
			}
			if err := utils.ClearPageCache(r.Context()); err != nil {
				logger.Warn("Failed to clear page cache",
					zap.String("image_id", req.ID),
					zap.Error(err))
			}
		} else if message == "No matching image files found" {
			if _, err := redisStore.GetMetadata(r.Context(), req.ID); err == nil {
				if delErr := redisStore.DeleteMetadata(r.Context(), req.ID); delErr == nil {
					_ = utils.ClearPageCache(r.Context())
					success = true
					message = "Removed orphaned metadata record"
					logger.Info("Cleaned up orphaned metadata without matching files",
						zap.String("image_id", req.ID))
				} else {
					logger.Warn("Failed to remove orphaned Redis metadata",
						zap.String("image_id", req.ID),
						zap.Error(delErr))
				}
			}
		}

		w.Header().Set("Content-Type", "application/json")
		if err := json.NewEncoder(w).Encode(DeleteResponse{
			Success: success,
			Message: message,
		}); err != nil {
			logger.Error("Failed to encode response",
				zap.String("image_id", req.ID),
				zap.Error(err))
			return
		}

		logger.Info("Delete operation completed",
			zap.String("image_id", req.ID),
			zap.Bool("success", success),
			zap.String("message", message))
	}
}

func deleteLocalImages(id string, basePath string) (bool, string) {
	formats := []string{"original", "webp", "avif"}
	orientations := []string{"landscape", "portrait"}

	deletedCount := 0
	errorCount := 0
	var lastError error

	for _, format := range formats {
		for _, orientation := range orientations {
			var dir string
			if format == "original" {
				dir = filepath.Join(basePath, format, orientation)
			} else {
				dir = filepath.Join(basePath, orientation, format)
			}

			files, err := filepath.Glob(filepath.Join(dir, id+".*"))
			if err != nil {
				logger.Error("Failed to find files",
					zap.String("image_id", id),
					zap.String("path", dir),
					zap.Error(err))
				errorCount++
				lastError = err
				continue
			}

			for _, file := range files {
				if err := os.Remove(file); err != nil {
					logger.Error("Failed to delete file",
						zap.String("file", file),
						zap.Error(err))
					errorCount++
					lastError = err
				} else {
					deletedCount++
				}
			}
		}
	}

	gifPath := filepath.Join(basePath, "gif")
	gifFiles, err := filepath.Glob(filepath.Join(gifPath, id+".*"))
	if err != nil {
		logger.Error("Failed to find GIF files",
			zap.String("image_id", id),
			zap.String("path", gifPath),
			zap.Error(err))
		errorCount++
		lastError = err
	} else {
		for _, file := range gifFiles {
			if err := os.Remove(file); err != nil {
				logger.Error("Failed to delete GIF file",
					zap.String("file", file),
					zap.Error(err))
				errorCount++
				lastError = err
			} else {
				deletedCount++
			}
		}
	}

	if errorCount > 0 {
		return false, fmt.Sprintf("Partial deletion failure: %d files deleted successfully, %d failed: %v",
			deletedCount, errorCount, lastError)
	}
	if deletedCount == 0 {
		return false, "No matching image files found"
	}
	return true, fmt.Sprintf("Successfully deleted %d images", deletedCount)
}
