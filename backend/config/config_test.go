package config

import (
	"path/filepath"
	"testing"
)

func TestLoadEnvLocalStorageAndBounds(t *testing.T) {
	t.Setenv("LOCAL_STORAGE_PATH", "custom/images")
	t.Setenv("CLEANUP_INTERVAL", "0")
	t.Setenv("IMAGE_QUALITY", "200")
	t.Setenv("SPEED", "-3")
	t.Setenv("MAX_UPLOAD_COUNT", "0")
	t.Setenv("WORKER_THREADS", "-1")
	t.Setenv("WORKER_POOL_SIZE", "0")
	t.Setenv("MAX_UPLOAD_SIZE_MB", "-10")
	t.Setenv("STORAGE_TYPE", " S3 ")
	t.Setenv("S3_ACL", "none")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error: %v", err)
	}

	wantPath := filepath.Join(".", "custom/images")
	if cfg.ImageBasePath != wantPath {
		t.Errorf("ImageBasePath = %q, want %q", cfg.ImageBasePath, wantPath)
	}
	if cfg.StorageType != StorageTypeS3 || !cfg.S3Enabled {
		t.Errorf("expected S3 enabled, got storage=%q enabled=%v", cfg.StorageType, cfg.S3Enabled)
	}
	if cfg.S3ACL != "none" {
		t.Errorf("S3ACL = %q, want %q", cfg.S3ACL, "none")
	}
	if cfg.CleanupInterval != 1 {
		t.Errorf("CleanupInterval = %d, want 1", cfg.CleanupInterval)
	}
	if cfg.ImageQuality != 100 {
		t.Errorf("ImageQuality = %d, want 100", cfg.ImageQuality)
	}
	if cfg.Speed != 0 {
		t.Errorf("Speed = %d, want 0", cfg.Speed)
	}
	if cfg.MaxUploadCount != 1 || cfg.WorkerThreads != 1 || cfg.WorkerPoolSize != 1 {
		t.Errorf("expected lower bounds clamped to 1, got count=%d threads=%d pool=%d",
			cfg.MaxUploadCount, cfg.WorkerThreads, cfg.WorkerPoolSize)
	}
	if cfg.MaxUploadSizeMB != 200 {
		t.Errorf("MaxUploadSizeMB = %d, want default 200", cfg.MaxUploadSizeMB)
	}
}
