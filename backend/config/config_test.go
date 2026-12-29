package config

import (
	"path/filepath"
	"testing"
)

func TestLoadDefaultsAndSecrets(t *testing.T) {
	t.Setenv("API_KEY", "  my-secret-key  ")
	t.Setenv("REDIS_PASSWORD", "redis-pass")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error: %v", err)
	}

	if cfg.APIKey != "my-secret-key" {
		t.Errorf("APIKey = %q, want trimmed secret", cfg.APIKey)
	}
	if cfg.RedisPassword != "redis-pass" {
		t.Errorf("RedisPassword = %q, want redis-pass", cfg.RedisPassword)
	}
	if cfg.ImageBasePath != filepath.Join(".", ImageBasePath) {
		t.Errorf("ImageBasePath = %q, want %q", cfg.ImageBasePath, filepath.Join(".", ImageBasePath))
	}
	if cfg.RedisHost != "127.0.0.1" || cfg.RedisPort != "6379" || cfg.RedisDB != 0 {
		t.Errorf("unexpected Redis defaults: %s:%s/%d", cfg.RedisHost, cfg.RedisPort, cfg.RedisDB)
	}
	if cfg.ImageQuality != 80 || cfg.MaxUploadCount != 20 || cfg.MaxUploadSizeMB != 200 {
		t.Errorf("unexpected upload defaults: q=%d count=%d sizeMB=%d",
			cfg.ImageQuality, cfg.MaxUploadCount, cfg.MaxUploadSizeMB)
	}
	if cfg.GetClientConfig().AvifSupport {
		t.Error("expected AvifSupport to be false")
	}
}
