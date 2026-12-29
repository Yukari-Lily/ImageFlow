package handlers

import (
	"testing"

	"github.com/Yuri-NagaSaki/ImageFlow/config"
)

func TestBuildImageInfoFormatFiltering(t *testing.T) {
	pngData := map[string]string{
		"originalName": "miku.png",
		"format":       "png",
		"orientation":  "portrait",
		"uploadTime":   "2026-12-29T10:00:00Z",
		"width":        "800",
		"height":       "1200",
		"tags":         "anime, , miku",
		"paths":        `{"original":"original/portrait/id1.png","webp":"portrait/webp/id1.webp","avif":"portrait/avif/id1.avif"}`,
		"sizes":        `{"original":50000,"webp":12000,"avif":9000}`,
	}
	gifData := map[string]string{
		"originalName": "dance.gif",
		"format":       "gif",
		"orientation":  "landscape",
		"uploadTime":   "2026-12-29T11:00:00Z",
		"width":        "640",
		"height":       "360",
		"paths":        `{"original":"gif/id2.gif"}`,
		"sizes":        `{"original":123456,"webp":123456,"avif":123456}`,
	}

	// PNG must NOT appear in gif filter
	if _, ok := buildImageInfo("id1", pngData, queryParams{format: "gif", orientation: "all"}, "/images", "local"); ok {
		t.Fatal("expected PNG to be excluded from format=gif")
	}

	// GIF must NOT appear in webp or avif filters
	if _, ok := buildImageInfo("id2", gifData, queryParams{format: "webp", orientation: "all"}, "/images", "local"); ok {
		t.Fatal("expected GIF to be excluded from format=webp")
	}
	if _, ok := buildImageInfo("id2", gifData, queryParams{format: "avif", orientation: "all"}, "/images", "local"); ok {
		t.Fatal("expected GIF to be excluded from format=avif")
	}

	// GIF under format=gif must preserve format, filename, URL, and non-zero size
	gifEntry, ok := buildImageInfo("id2", gifData, queryParams{format: "gif", orientation: "all"}, "https://cdn.example.com/", "s3")
	if !ok {
		t.Fatal("expected GIF to be included in format=gif")
	}
	if gifEntry.info.Format != "gif" {
		t.Errorf("GIF Format = %q, want gif", gifEntry.info.Format)
	}
	if gifEntry.info.FileName != "dance.gif" {
		t.Errorf("GIF FileName = %q, want dance.gif", gifEntry.info.FileName)
	}
	if gifEntry.info.Size != 123456 {
		t.Errorf("GIF Size = %d, want 123456", gifEntry.info.Size)
	}
	if gifEntry.info.URL != "https://cdn.example.com/gif/id2.gif" {
		t.Errorf("GIF URL = %q, want https://cdn.example.com/gif/id2.gif", gifEntry.info.URL)
	}

	// PNG under format=webp returns webp size, dimensions, clean tags, and .webp filename
	pngEntry, ok := buildImageInfo("id1", pngData, queryParams{format: "webp", orientation: "all"}, "/images", "local")
	if !ok {
		t.Fatal("expected PNG to be included in format=webp")
	}
	if pngEntry.info.Size != 12000 {
		t.Errorf("PNG webp Size = %d, want 12000", pngEntry.info.Size)
	}
	if pngEntry.info.FileName != "miku.webp" {
		t.Errorf("PNG webp FileName = %q, want miku.webp", pngEntry.info.FileName)
	}
	if pngEntry.info.Width != 800 || pngEntry.info.Height != 1200 {
		t.Errorf("PNG dimensions = %dx%d, want 800x1200", pngEntry.info.Width, pngEntry.info.Height)
	}
	if len(pngEntry.info.Tags) != 2 || pngEntry.info.Tags[0] != "anime" || pngEntry.info.Tags[1] != "miku" {
		t.Errorf("PNG tags = %#v, want [anime miku]", pngEntry.info.Tags)
	}

	// Failed WebP/AVIF conversion (paths JSON present, webp/avif empty) must fall back to original URL
	failedConvert := map[string]string{
		"originalName": "raw.png",
		"format":       "png",
		"orientation":  "landscape",
		"paths":        `{"original":"original/landscape/id3.png"}`,
		"sizes":        `{"original":42000,"webp":42000,"avif":42000}`,
	}
	failedEntry, ok := buildImageInfo("id3", failedConvert, queryParams{format: "webp", orientation: "all"}, "/images", "local")
	if !ok {
		t.Fatal("expected failedConvert to be returned")
	}
	wantOrig := "/images/original/landscape/id3.png"
	if failedEntry.info.URLs["webp"] != wantOrig || failedEntry.info.URLs["avif"] != wantOrig || failedEntry.info.URL != wantOrig {
		t.Errorf("expected fallback to original URL %q, got webp=%q avif=%q url=%q",
			wantOrig, failedEntry.info.URLs["webp"], failedEntry.info.URLs["avif"], failedEntry.info.URL)
	}

	// Legacy entry without paths JSON should still infer converted paths
	legacyData := map[string]string{
		"originalName": "old.png",
		"format":       "png",
		"orientation":  "portrait",
	}
	legacyEntry, ok := buildImageInfo("id4", legacyData, queryParams{format: "webp", orientation: "all"}, "/images", "local")
	if !ok {
		t.Fatal("expected legacyData to be returned")
	}
	if legacyEntry.info.URLs["webp"] != "/images/portrait/webp/id4.webp" {
		t.Errorf("legacy webp URL = %q, want /images/portrait/webp/id4.webp", legacyEntry.info.URLs["webp"])
	}
}

func TestIsWithinImageLimitsAndConcurrency(t *testing.T) {
	if !isWithinImageLimits(3840, 2160) || !isWithinImageLimits(7680, 4320) {
		t.Error("expected 4K and 8K dimensions to be allowed")
	}
	if isWithinImageLimits(0, 100) || isWithinImageLimits(100, -1) {
		t.Error("expected non-positive dimensions to be rejected")
	}
	if isWithinImageLimits(25000, 100) || isWithinImageLimits(12000, 12000) {
		t.Error("expected oversized/decompression-bomb dimensions to be rejected")
	}

	if got := maxUploadConcurrency(&config.Config{WorkerPoolSize: 0}); got != 1 {
		t.Errorf("maxUploadConcurrency(0) = %d, want 1", got)
	}
	if got := maxUploadConcurrency(&config.Config{WorkerPoolSize: 20}); got != 4 {
		t.Errorf("maxUploadConcurrency(20) = %d, want 4", got)
	}
}

func TestIsValidImageID(t *testing.T) {
	valid := []string{"20261229_120000_abcd1234", "img-1", "abc_DEF_09"}
	for _, id := range valid {
		if !isValidImageID(id) {
			t.Errorf("expected %q to be valid", id)
		}
	}

	invalid := []string{"", "*", "a*b", "a?b", "../secret", "a/b", "a\\b", "id[0]", "..", "id with space"}
	for _, id := range invalid {
		if isValidImageID(id) {
			t.Errorf("expected %q to be invalid", id)
		}
	}
}

func TestIsValidAPIKeyRejectsEmpty(t *testing.T) {
	if isValidAPIKey("", "") {
		t.Error("empty provided and configured key must be rejected")
	}
	if isValidAPIKey("secret", "") {
		t.Error("empty configured key must reject all tokens")
	}
	if isValidAPIKey("", "secret") {
		t.Error("empty provided key must be rejected")
	}
	if !isValidAPIKey("secret", "secret") {
		t.Error("matching non-empty key must succeed")
	}
}
