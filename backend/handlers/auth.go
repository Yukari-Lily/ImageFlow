package handlers

import (
	"crypto/subtle"
	"net/http"
	"strings"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/errors"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"go.uber.org/zap"
)

// maskAPIKey returns a masked version of the API key for safe logging
// Shows first 4 characters followed by asterisks
func maskAPIKey(key string) string {
	if len(key) <= 4 {
		return "****"
	}
	return key[:4] + "****"
}

// AuthResponse represents the response for API key validation
type AuthResponse struct {
	Valid bool   `json:"valid"`           // Whether the API key is valid
	Error string `json:"error,omitempty"` // Error message if validation fails
}

// extractBearerToken extracts a non-empty Bearer token from the Authorization header.
func extractBearerToken(r *http.Request) (string, bool) {
	authHeader := strings.TrimSpace(r.Header.Get("Authorization"))
	if authHeader == "" {
		return "", false
	}
	parts := strings.SplitN(authHeader, " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		return "", false
	}
	token := strings.TrimSpace(parts[1])
	if token == "" {
		return "", false
	}
	return token, true
}

func isValidAPIKey(providedKey, configuredKey string) bool {
	if configuredKey == "" || providedKey == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(providedKey), []byte(configuredKey)) == 1
}

// ValidateAPIKey provides an endpoint to validate API keys
func ValidateAPIKey(cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if cfg.APIKey == "" {
			logger.Error("API_KEY is not configured; denying API key validation")
			errors.WriteError(w, errors.ErrInvalidAPIKey)
			return
		}

		providedKey, ok := extractBearerToken(r)
		if !ok {
			errors.WriteError(w, errors.ErrInvalidAPIKey)
			return
		}

		// Validate API key using constant-time comparison to prevent timing attacks
		if isValidAPIKey(providedKey, cfg.APIKey) {
			w.WriteHeader(http.StatusOK)
			w.Write([]byte(`{"valid":true}`))
			logger.Debug("API key validated successfully")
		} else {
			errors.WriteError(w, errors.ErrInvalidAPIKey)
			logger.Warn("API key validation failed",
				zap.String("masked_key", maskAPIKey(providedKey)))
		}
	}
}

// RequireAPIKey middleware to validate API key before processing requests
func RequireAPIKey(cfg *config.Config, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if cfg.APIKey == "" {
			logger.Error("API_KEY is not configured; denying protected request",
				zap.String("path", r.URL.Path),
				zap.String("method", r.Method))
			errors.WriteError(w, errors.ErrInvalidAPIKey)
			return
		}

		providedKey, ok := extractBearerToken(r)
		if !ok {
			errors.WriteError(w, errors.ErrInvalidAPIKey)
			logger.Warn("Missing or invalid Authorization header",
				zap.String("path", r.URL.Path),
				zap.String("method", r.Method))
			return
		}

		// Validate API key using constant-time comparison to prevent timing attacks
		if !isValidAPIKey(providedKey, cfg.APIKey) {
			errors.WriteError(w, errors.ErrInvalidAPIKey)
			logger.Warn("API key validation failed",
				zap.String("path", r.URL.Path),
				zap.String("method", r.Method),
				zap.String("masked_key", maskAPIKey(providedKey)))
			return
		}

		// If API key is valid, proceed to next handler
		next(w, r)
	}
}
