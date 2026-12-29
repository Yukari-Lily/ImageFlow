package handlers

import (
	"encoding/json"
	"net/http"
	"sort"

	"github.com/Yuri-NagaSaki/ImageFlow/utils"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/errors"
	"github.com/Yuri-NagaSaki/ImageFlow/utils/logger"
	"go.uber.org/zap"
)

// TagsResponse represents the response for /api/tags.
type TagsResponse struct {
	Tags []string `json:"tags"`
}

// TagsHandler returns all unique image tags stored in Redis.
func TagsHandler() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		tags, err := utils.GetAllUniqueTags(r.Context())
		if err != nil {
			logger.Error("Failed to retrieve tags", zap.Error(err))
			errors.HandleError(w, errors.ErrInternal, "Failed to retrieve tags", err)
			return
		}
		sort.Strings(tags)

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(TagsResponse{Tags: tags})
	}
}
