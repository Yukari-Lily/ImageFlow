package config

import (
	"os"
	"path/filepath"
	"strings"

	"github.com/joho/godotenv"
)

// Fixed runtime defaults tailored for single-node local Docker deployment.
const (
	ServerAddr      = "0.0.0.0:8686"
	ImageBasePath   = "static/images"
	MaxUploadCount  = 20
	MaxUploadSizeMB = 200
	ImageQuality    = 80
	WorkerThreads   = 4
	WorkerPoolSize  = 4
	RedisHost       = "127.0.0.1"
	RedisPort       = "6379"
	RedisDB         = 0
	StorageTypeName = "local"
)

// Config stores the application configuration.
type Config struct {
	ServerAddr      string
	ImageBasePath   string
	APIKey          string
	MaxUploadCount  int
	MaxUploadSizeMB int
	ImageQuality    int
	WorkerThreads   int
	WorkerPoolSize  int
	RedisHost       string
	RedisPort       string
	RedisPassword   string
	RedisDB         int
}

// ClientConfig represents the subset exposed to the web frontend.
type ClientConfig struct {
	MaxUploadCount int  `json:"maxUploadCount"`
	ImageQuality   int  `json:"imageQuality"`
	AvifSupport    bool `json:"avifSupport"`
}

// GetClientConfig returns configuration safe to expose to clients.
func (c *Config) GetClientConfig() ClientConfig {
	return ClientConfig{
		MaxUploadCount: c.MaxUploadCount,
		ImageQuality:   c.ImageQuality,
		AvifSupport:    false,
	}
}

// Load returns the hardcoded configuration populated with secrets from env/.env.
func Load() (*Config, error) {
	_ = godotenv.Load()

	return &Config{
		ServerAddr:      ServerAddr,
		ImageBasePath:   filepath.Join(".", ImageBasePath),
		APIKey:          strings.TrimSpace(os.Getenv("API_KEY")),
		MaxUploadCount:  MaxUploadCount,
		MaxUploadSizeMB: MaxUploadSizeMB,
		ImageQuality:    ImageQuality,
		WorkerThreads:   WorkerThreads,
		WorkerPoolSize:  WorkerPoolSize,
		RedisHost:       RedisHost,
		RedisPort:       RedisPort,
		RedisPassword:   os.Getenv("REDIS_PASSWORD"),
		RedisDB:         RedisDB,
	}, nil
}
