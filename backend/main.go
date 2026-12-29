package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/handlers"
	"github.com/Yuri-NagaSaki/ImageFlow/utils"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"github.com/h2non/bimg"
	"go.uber.org/zap"
)

// corsMiddleware adds CORS headers to all responses without leaking wildcard origins
// when ALLOWED_ORIGINS is explicitly configured as an allowlist.
func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		allowedOrigins := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS"))
		if allowedOrigins == "" {
			allowedOrigins = "*"
		}

		origin := r.Header.Get("Origin")
		if allowedOrigins == "*" {
			w.Header().Set("Access-Control-Allow-Origin", "*")
		} else {
			w.Header().Add("Vary", "Origin")
			if origin != "" {
				for _, allowedOrigin := range strings.Split(allowedOrigins, ",") {
					if strings.TrimSpace(allowedOrigin) == origin {
						w.Header().Set("Access-Control-Allow-Origin", origin)
						w.Header().Set("Access-Control-Allow-Credentials", "true")
						break
					}
				}
			}
		}

		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With")
		w.Header().Set("Access-Control-Max-Age", "86400")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// staticImageFileSystem blocks directory listings and hides internal metadata JSON files.
type staticImageFileSystem struct {
	fs http.FileSystem
}

func (s staticImageFileSystem) Open(name string) (http.File, error) {
	cleaned := strings.TrimPrefix(filepath.ToSlash(filepath.Clean("/"+name)), "/")
	if cleaned == "metadata" || strings.HasPrefix(cleaned, "metadata/") {
		return nil, os.ErrNotExist
	}
	f, err := s.fs.Open(name)
	if err != nil {
		return nil, err
	}
	stat, err := f.Stat()
	if err != nil {
		_ = f.Close()
		return nil, err
	}
	if stat.IsDir() {
		_ = f.Close()
		return nil, os.ErrNotExist
	}
	return f, nil
}

func main() {
	if err := logger.InitBasicLogger(); err != nil {
		fmt.Fprintf(os.Stderr, "Failed to initialize basic logger: %v\n", err)
		os.Exit(1)
	}

	cfg, err := config.Load()
	if err != nil {
		logger.Fatal("Failed to load config", zap.Error(err))
	}

	if err := logger.InitLogger(cfg); err != nil {
		logger.Fatal("Failed to initialize logger", zap.Error(err))
	}
	defer logger.Log.Sync()

	if cfg.APIKey == "" {
		logger.Error("API_KEY is empty; all protected endpoints will deny requests until API_KEY is configured")
	}

	// Initialize libvips for image processing
	utils.InitVips(cfg)
	logger.Info("Initialized libvips",
		zap.Int("worker_threads", cfg.WorkerThreads))

	// Initialize storage provider (also initializes S3 client once when using S3)
	if err := utils.InitStorage(cfg); err != nil {
		logger.Fatal("Failed to initialize storage", zap.Error(err))
	}

	// Initialize metadata store
	if err := utils.InitMetadataStore(cfg); err != nil {
		logger.Fatal("Failed to initialize metadata store", zap.Error(err))
	}

	// Ensure local image directories exist when using local storage
	if cfg.StorageType == config.StorageTypeLocal {
		ensureDirectories(cfg)
	}

	// Initialize and start image cleaner
	utils.InitCleaner(cfg)
	logger.Info("Image cleaner started")

	// Register routes on a dedicated ServeMux
	mux := http.NewServeMux()

	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if utils.IsRedisMetadataStore() {
			pingCtx, pingCancel := context.WithTimeout(r.Context(), 2*time.Second)
			defer pingCancel()
			if err := utils.RedisClient.Ping(pingCtx).Err(); err != nil {
				w.WriteHeader(http.StatusServiceUnavailable)
				_ = json.NewEncoder(w).Encode(map[string]string{
					"status": "degraded",
					"error":  "redis unavailable",
				})
				return
			}
		}
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	})

	mux.HandleFunc("/api/validate-api-key", handlers.ValidateAPIKey(cfg))
	mux.HandleFunc("/api/upload", handlers.RequireAPIKey(cfg, handlers.UploadHandler(cfg)))
	mux.HandleFunc("/api/images", handlers.RequireAPIKey(cfg, handlers.ListImagesHandler(cfg)))
	mux.HandleFunc("/api/delete-image", handlers.RequireAPIKey(cfg, handlers.DeleteImageHandler(cfg)))
	mux.HandleFunc("/api/config", handlers.RequireAPIKey(cfg, handlers.ConfigHandler(cfg)))
	mux.HandleFunc("/api/tags", handlers.RequireAPIKey(cfg, handlers.TagsHandler(cfg)))
	mux.HandleFunc("/api/debug/tags", handlers.RequireAPIKey(cfg, handlers.DebugTagsHandler(cfg)))

	mux.HandleFunc("/api/trigger-cleanup", handlers.RequireAPIKey(cfg, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusMethodNotAllowed)
			_ = json.NewEncoder(w).Encode(map[string]string{
				"error": "Method not allowed",
			})
			return
		}

		utils.TriggerCleanup()

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(map[string]string{
			"status":  "success",
			"message": "Cleanup process triggered",
		})
	}))

	if cfg.StorageType == config.StorageTypeS3 {
		mux.HandleFunc("/api/random", handlers.RandomImageHandler(utils.S3Client, cfg))
	} else {
		mux.HandleFunc("/api/random", handlers.LocalRandomImageHandler(cfg))
		if !filepath.IsAbs(cfg.ImageBasePath) {
			cfg.ImageBasePath = filepath.Join(".", cfg.ImageBasePath)
		}
		fs := staticImageFileSystem{fs: http.Dir(cfg.ImageBasePath)}
		mux.Handle("/images/", http.StripPrefix("/images/", http.FileServer(fs)))
	}

	server := &http.Server{
		Addr:              cfg.ServerAddr,
		Handler:           corsMiddleware(mux),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		logger.Info("Starting server",
			zap.String("address", cfg.ServerAddr),
			zap.String("storage_type", string(cfg.StorageType)),
			zap.Bool("cors_enabled", true))

		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Fatal("Server error", zap.Error(err))
		}
	}()

	<-quit
	logger.Info("Server is shutting down...")

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// Drain HTTP requests first so in-flight uploads never send to a closed worker pool
	if err := server.Shutdown(ctx); err != nil {
		logger.Error("Server forced to shutdown", zap.Error(err))
	}

	if utils.Cleaner != nil {
		logger.Info("Stopping image cleaner...")
		utils.Cleaner.Stop()
	}

	if workerPool := utils.GetWorkerPool(); workerPool != nil {
		logger.Info("Shutting down worker pool...")
		workerPool.Shutdown()
	}

	bimg.Shutdown()
	logger.Info("Server shutdown completed")
}

// ensureDirectories creates necessary directory structure for local images
func ensureDirectories(cfg *config.Config) {
	dirs := []string{
		filepath.Join(cfg.ImageBasePath, "original", "landscape"),
		filepath.Join(cfg.ImageBasePath, "original", "portrait"),
		filepath.Join(cfg.ImageBasePath, "landscape", "webp"),
		filepath.Join(cfg.ImageBasePath, "landscape", "avif"),
		filepath.Join(cfg.ImageBasePath, "portrait", "webp"),
		filepath.Join(cfg.ImageBasePath, "portrait", "avif"),
		filepath.Join(cfg.ImageBasePath, "gif"),
	}

	for _, dir := range dirs {
		if err := os.MkdirAll(dir, 0755); err != nil {
			logger.Error("Failed to create directory",
				zap.String("dir", dir),
				zap.Error(err))
		} else {
			logger.Debug("Ensured directory", zap.String("dir", dir))
		}
	}
}
