package utils

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"go.uber.org/zap"
)

// StorageProvider defines image file storage operations.
type StorageProvider interface {
	Store(ctx context.Context, key string, data []byte) error
	Get(ctx context.Context, key string) ([]byte, error)
	Delete(ctx context.Context, key string) error
}

// LocalStorage persists image files on the local filesystem.
type LocalStorage struct {
	BasePath string
}

// NewLocalStorage ensures local storage directories exist.
func NewLocalStorage(basePath string) (*LocalStorage, error) {
	dirs := []string{
		filepath.Join(basePath, "original", "landscape"),
		filepath.Join(basePath, "original", "portrait"),
		filepath.Join(basePath, "landscape", "webp"),
		filepath.Join(basePath, "portrait", "webp"),
		filepath.Join(basePath, "gif"),
	}

	for _, dir := range dirs {
		if err := os.MkdirAll(dir, 0755); err != nil {
			return nil, fmt.Errorf("failed to create directory %s: %v", dir, err)
		}
	}
	return &LocalStorage{BasePath: basePath}, nil
}

func safeLocalPath(basePath, key string) (string, error) {
	cleanBase, err := filepath.Abs(basePath)
	if err != nil {
		return "", fmt.Errorf("invalid base path: %v", err)
	}
	fullPath := filepath.Clean(filepath.Join(cleanBase, key))
	rel, err := filepath.Rel(cleanBase, fullPath)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
		return "", fmt.Errorf("invalid storage key: %s", key)
	}
	return fullPath, nil
}

func (ls *LocalStorage) Store(ctx context.Context, key string, data []byte) error {
	fullPath, err := safeLocalPath(ls.BasePath, key)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(fullPath), 0755); err != nil {
		return fmt.Errorf("failed to create directory: %v", err)
	}
	if err := os.WriteFile(fullPath, data, 0644); err != nil {
		return fmt.Errorf("failed to write file: %v", err)
	}
	logger.Info("File stored locally", zap.String("key", key))
	return nil
}

func (ls *LocalStorage) Get(ctx context.Context, key string) ([]byte, error) {
	fullPath, err := safeLocalPath(ls.BasePath, key)
	if err != nil {
		return nil, err
	}
	return os.ReadFile(fullPath)
}

func (ls *LocalStorage) Delete(ctx context.Context, key string) error {
	fullPath, err := safeLocalPath(ls.BasePath, key)
	if err != nil {
		return err
	}
	return os.Remove(fullPath)
}

// Storage is the global local storage instance.
var Storage StorageProvider

// InitStorage initializes local filesystem storage.
func InitStorage(cfg *config.Config) error {
	var err error
	Storage, err = NewLocalStorage(cfg.ImageBasePath)
	return err
}
