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

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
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

// staticImageFileSystem blocks directory listings and hides internal metadata paths.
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
		fmt.Fprintf(os.Stderr, "Failed to initialize logger: %v\n", err)
		os.Exit(1)
	}
	defer func() { _ = logger.Log.Sync() }()

	cfg, err := config.Load()
	if err != nil {
		logger.Fatal("Failed to load config", zap.Error(err))
	}
	if cfg.APIKey == "" {
		logger.Error("API_KEY is empty; all protected endpoints will deny requests until API_KEY is configured")
	}

	utils.InitVips(cfg)

	if err := utils.InitStorage(cfg); err != nil {
		logger.Fatal("Failed to initialize local storage", zap.Error(err))
	}
	if err := utils.InitMetadataStore(cfg); err != nil {
		logger.Fatal("Failed to initialize Redis metadata store", zap.Error(err))
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		pingCtx, pingCancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer pingCancel()
		if err := utils.RedisClient.Ping(pingCtx).Err(); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			_ = json.NewEncoder(w).Encode(map[string]string{"status": "degraded", "error": "redis unavailable"})
			return
		}
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	})

	mux.HandleFunc("/api/validate-api-key", handlers.ValidateAPIKey(cfg))
	mux.HandleFunc("/api/upload", handlers.RequireAPIKey(cfg, handlers.UploadHandler(cfg)))
	mux.HandleFunc("/api/images", handlers.RequireAPIKey(cfg, handlers.ListImagesHandler()))
	mux.HandleFunc("/api/delete-image", handlers.RequireAPIKey(cfg, handlers.DeleteImageHandler(cfg)))
	mux.HandleFunc("/api/config", handlers.RequireAPIKey(cfg, handlers.ConfigHandler(cfg)))
	mux.HandleFunc("/api/tags", handlers.RequireAPIKey(cfg, handlers.TagsHandler()))

	fs := staticImageFileSystem{fs: http.Dir(cfg.ImageBasePath)}
	mux.Handle("/images/", http.StripPrefix("/images/", http.FileServer(fs)))

	server := &http.Server{
		Addr:              cfg.ServerAddr,
		Handler:           corsMiddleware(mux),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		logger.Info("Starting ImageFlow backend", zap.String("address", cfg.ServerAddr))
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Fatal("Server error", zap.Error(err))
		}
	}()

	<-quit
	logger.Info("Server is shutting down...")

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		logger.Error("Server forced to shutdown", zap.Error(err))
	}
	if workerPool := utils.GetWorkerPool(); workerPool != nil {
		workerPool.Shutdown()
	}
	bimg.Shutdown()
	logger.Info("Server shutdown completed")
}
