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
		"paths":        `{"original":"original/portrait/id1.png","webp":"portrait/webp/id1.webp"}`,
		"sizes":        `{"original":50000,"webp":12000}`,
	}
	gifData := map[string]string{
		"originalName": "dance.gif",
		"format":       "gif",
		"orientation":  "landscape",
		"uploadTime":   "2026-12-29T11:00:00Z",
		"width":        "640",
		"height":       "360",
		"paths":        `{"original":"gif/id2.gif"}`,
		"sizes":        `{"original":123456,"webp":123456}`,
	}

	if _, ok := buildImageInfo("id1", pngData, queryParams{format: "gif", orientation: "all"}); ok {
		t.Fatal("expected PNG to be excluded from format=gif")
	}
	if _, ok := buildImageInfo("id2", gifData, queryParams{format: "webp", orientation: "all"}); ok {
		t.Fatal("expected GIF to be excluded from format=webp")
	}

	gifEntry, ok := buildImageInfo("id2", gifData, queryParams{format: "gif", orientation: "all"})
	if !ok {
		t.Fatal("expected GIF to be included in format=gif")
	}
	if gifEntry.info.Format != "gif" || gifEntry.info.FileName != "dance.gif" || gifEntry.info.Size != 123456 || gifEntry.info.URL != "/images/gif/id2.gif" {
		t.Fatalf("unexpected GIF entry: %+v", gifEntry.info)
	}

	pngEntry, ok := buildImageInfo("id1", pngData, queryParams{format: "webp", orientation: "all"})
	if !ok {
		t.Fatal("expected PNG to be included in format=webp")
	}
	if pngEntry.info.Size != 12000 || pngEntry.info.FileName != "miku.webp" || pngEntry.info.Width != 800 || pngEntry.info.Height != 1200 {
		t.Fatalf("unexpected PNG entry: %+v", pngEntry.info)
	}
	if len(pngEntry.info.Tags) != 2 || pngEntry.info.Tags[0] != "anime" || pngEntry.info.Tags[1] != "miku" {
		t.Errorf("PNG tags = %#v, want [anime miku]", pngEntry.info.Tags)
	}
	if _, hasAVIF := pngEntry.info.URLs["avif"]; hasAVIF {
		t.Error("expected no avif URL in response")
	}

	failedConvert := map[string]string{
		"originalName": "raw.png",
		"format":       "png",
		"orientation":  "landscape",
		"paths":        `{"original":"original/landscape/id3.png"}`,
		"sizes":        `{"original":42000,"webp":42000}`,
	}
	failedEntry, ok := buildImageInfo("id3", failedConvert, queryParams{format: "webp", orientation: "all"})
	if !ok {
		t.Fatal("expected failedConvert to be returned")
	}
	wantOrig := "/images/original/landscape/id3.png"
	if failedEntry.info.URLs["webp"] != wantOrig || failedEntry.info.URL != wantOrig {
		t.Errorf("expected fallback to original URL %q, got webp=%q url=%q",
			wantOrig, failedEntry.info.URLs["webp"], failedEntry.info.URL)
	}

	legacyData := map[string]string{
		"originalName": "old.png",
		"format":       "png",
		"orientation":  "portrait",
	}
	legacyEntry, ok := buildImageInfo("id4", legacyData, queryParams{format: "webp", orientation: "all"})
	if !ok || legacyEntry.info.URLs["webp"] != "/images/portrait/webp/id4.webp" {
		t.Fatalf("unexpected legacy entry: ok=%v info=%+v", ok, legacyEntry.info)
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
	for _, id := range []string{"20261229_120000_abcd1234", "img-1", "abc_DEF_09"} {
		if !isValidImageID(id) {
			t.Errorf("expected %q to be valid", id)
		}
	}
	for _, id := range []string{"", "*", "a*b", "a?b", "../secret", "a/b", "a\\b", "id[0]", "..", "id with space"} {
		if isValidImageID(id) {
			t.Errorf("expected %q to be invalid", id)
		}
	}
}

func TestIsValidAPIKeyRejectsEmpty(t *testing.T) {
	if isValidAPIKey("", "") || isValidAPIKey("secret", "") || isValidAPIKey("", "secret") {
		t.Error("empty provided or configured key must be rejected")
	}
	if !isValidAPIKey("secret", "secret") {
		t.Error("matching non-empty key must succeed")
	}
}
