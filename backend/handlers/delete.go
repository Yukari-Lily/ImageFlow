package handlers

import (
	"context"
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
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
	"go.uber.org/zap"
)

var validImageIDPattern = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,128}$`)

// isValidImageID prevents path traversal and glob injection on delete requests.
func isValidImageID(id string) bool {
	return validImageIDPattern.MatchString(id)
}

// DeleteRequest represents the request body for deleting an image
type DeleteRequest struct {
	ID string `json:"id"` // Image ID (filename without extension)
}

// DeleteResponse represents the response after deleting an image
type DeleteResponse struct {
	Success bool   `json:"success"` // Whether the operation was successful
	Message string `json:"message"` // Description of the result
}

// DeleteImageHandler returns a handler for deleting images
func DeleteImageHandler(cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Only accept POST method
		if r.Method != http.MethodPost {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusMethodNotAllowed)
			_ = json.NewEncoder(w).Encode(errors.NewError(errors.ErrInvalidParam, "Method not allowed", nil))
			return
		}

		// Parse the request body
		var req DeleteRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			errors.HandleError(w, errors.ErrInvalidParam, "Invalid request body", nil)
			logger.Warn("Failed to decode request body",
				zap.Error(err))
			return
		}

		req.ID = strings.TrimSpace(req.ID)
		if !isValidImageID(req.ID) {
			errors.HandleError(w, errors.ErrInvalidParam, "Invalid image ID", nil)
			logger.Warn("Rejected invalid image ID", zap.String("image_id", req.ID))
			return
		}

		logger.Info("Processing delete request",
			zap.String("image_id", req.ID),
			zap.String("storage_type", string(cfg.StorageType)))

		var success bool
		var message string

		// Delete based on storage type
		if cfg.StorageType == config.StorageTypeS3 {
			success, message = deleteS3Images(r.Context(), req.ID, cfg)
		} else {
			success, message = deleteLocalImages(req.ID, cfg.ImageBasePath)
		}

		// Clean up Redis metadata after file deletion, or purge orphaned metadata when files are already gone.
		if utils.IsRedisMetadataStore() {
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
		}

		// Prepare and send response
		resp := DeleteResponse{
			Success: success,
			Message: message,
		}

		w.Header().Set("Content-Type", "application/json")
		if err := json.NewEncoder(w).Encode(resp); err != nil {
			logger.Error("Failed to encode response",
				zap.String("image_id", req.ID),
				zap.Error(err))
			errors.HandleError(w, errors.ErrInternal, "Internal server error", nil)
			return
		}

		logger.Info("Delete operation completed",
			zap.String("image_id", req.ID),
			zap.Bool("success", success),
			zap.String("message", message))
	}
}

// deleteLocalImages deletes all formats of an image from local storage
func deleteLocalImages(id string, basePath string) (bool, string) {
	// Formats and orientations to check for image files
	formats := []string{"original", "webp", "avif"}
	orientations := []string{"landscape", "portrait"}

	deletedCount := 0
	errorCount := 0
	var lastError error

	// Find all matching image files and delete them
	for _, format := range formats {
		for _, orientation := range orientations {
			var path string
			if format == "original" {
				path = filepath.Join(basePath, format, orientation)
			} else {
				path = filepath.Join(basePath, orientation, format)
			}

			// Find matching files with glob pattern
			files, err := filepath.Glob(filepath.Join(path, id+".*"))
			if err != nil {
				logger.Error("Failed to find files",
					zap.String("image_id", id),
					zap.String("path", path),
					zap.Error(err))
				errorCount++
				lastError = err
				continue
			}

			// Delete each found file
			for _, file := range files {
				err := os.Remove(file)
				if err != nil {
					logger.Error("Failed to delete file",
						zap.String("file", file),
						zap.Error(err))
					errorCount++
					lastError = err
				} else {
					logger.Debug("Successfully deleted file",
						zap.String("file", file))
					deletedCount++
				}
			}
		}
	}

	// Check for GIF files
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
		// Delete each GIF file found
		for _, file := range gifFiles {
			err := os.Remove(file)
			if err != nil {
				logger.Error("Failed to delete GIF file",
					zap.String("file", file),
					zap.Error(err))
				errorCount++
				lastError = err
			} else {
				logger.Debug("Successfully deleted GIF file",
					zap.String("file", file))
				deletedCount++
			}
		}
	}

	// Determine operation result
	if errorCount > 0 {
		return false, fmt.Sprintf("Partial deletion failure: %d files deleted successfully, %d failed: %v",
			deletedCount, errorCount, lastError)
	}

	if deletedCount == 0 {
		return false, "No matching image files found"
	}

	return true, fmt.Sprintf("Successfully deleted %d images", deletedCount)
}

// deleteS3Images deletes all formats of an image from S3 storage
func deleteS3Images(ctx context.Context, id string, cfg *config.Config) (bool, string) {
	if !cfg.S3Enabled {
		return false, "S3 storage is not enabled"
	}
	if cfg.S3Bucket == "" {
		return false, "S3 bucket not configured"
	}
	if utils.S3Client == nil {
		return false, "S3 client not initialized"
	}

	formats := []string{"original", "webp", "avif"}
	orientations := []string{"landscape", "portrait"}

	var objectsToDelete []types.ObjectIdentifier
	var deletedPathsForLogging []string

	for _, format := range formats {
		for _, orientation := range orientations {
			var prefix string
			if format == "original" {
				prefix = fmt.Sprintf("%s/%s/%s.", format, orientation, id)
			} else {
				prefix = fmt.Sprintf("%s/%s/%s.", orientation, format, id)
			}

			paginator := s3.NewListObjectsV2Paginator(utils.S3Client, &s3.ListObjectsV2Input{
				Bucket: aws.String(cfg.S3Bucket),
				Prefix: aws.String(prefix),
			})

			for paginator.HasMorePages() {
				output, err := paginator.NextPage(ctx)
				if err != nil {
					logger.Error("Failed to list S3 objects",
						zap.String("prefix", prefix),
						zap.Error(err))
					continue
				}

				for _, obj := range output.Contents {
					key := aws.ToString(obj.Key)
					baseName := filepath.Base(key)
					if strings.HasPrefix(baseName, id+".") {
						objectsToDelete = append(objectsToDelete, types.ObjectIdentifier{
							Key: aws.String(key),
						})
						deletedPathsForLogging = append(deletedPathsForLogging, key)
					}
				}
			}
		}
	}

	gifPrefix := fmt.Sprintf("gif/%s.", id)
	gifPaginator := s3.NewListObjectsV2Paginator(utils.S3Client, &s3.ListObjectsV2Input{
		Bucket: aws.String(cfg.S3Bucket),
		Prefix: aws.String(gifPrefix),
	})

	for gifPaginator.HasMorePages() {
		output, err := gifPaginator.NextPage(ctx)
		if err != nil {
			logger.Error("Failed to list S3 GIF objects",
				zap.String("prefix", gifPrefix),
				zap.Error(err))
			continue
		}

		for _, obj := range output.Contents {
			key := aws.ToString(obj.Key)
			baseName := filepath.Base(key)
			if strings.HasPrefix(baseName, id+".") {
				objectsToDelete = append(objectsToDelete, types.ObjectIdentifier{
					Key: aws.String(key),
				})
				deletedPathsForLogging = append(deletedPathsForLogging, key)
			}
		}
	}

	if len(objectsToDelete) == 0 {
		return false, "No matching image files found"
	}

	delOut, err := utils.S3Client.DeleteObjects(ctx, &s3.DeleteObjectsInput{
		Bucket: aws.String(cfg.S3Bucket),
		Delete: &types.Delete{
			Objects: objectsToDelete,
			Quiet:   aws.Bool(false),
		},
	})
	if err != nil {
		logger.Error("Failed to delete S3 objects",
			zap.String("image_id", id),
			zap.Error(err))
		return false, fmt.Sprintf("Deletion failed: %v", err)
	}
	if delOut != nil && len(delOut.Errors) > 0 {
		firstErr := delOut.Errors[0]
		logger.Error("Partial S3 delete failure",
			zap.String("image_id", id),
			zap.Int("error_count", len(delOut.Errors)),
			zap.String("key", aws.ToString(firstErr.Key)),
			zap.String("message", aws.ToString(firstErr.Message)))
		return false, fmt.Sprintf("Partial deletion failure: %d object(s) failed", len(delOut.Errors))
	}

	for _, p := range deletedPathsForLogging {
		logger.Debug("Successfully deleted file from S3", zap.String("path", p))
	}

	return true, fmt.Sprintf("Successfully deleted %d images", len(objectsToDelete))
}
