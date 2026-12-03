package controllers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

// The app reads all three fields to decide between blocking, a dismissible update bar, and
// installing a critical patch at once.
func TestAppConfigReturnsVersionFields(t *testing.T) {
	gin.SetMode(gin.TestMode)
	t.Setenv("MIN_APP_VERSION", "1.1.0")
	t.Setenv("LATEST_APP_VERSION", "1.2.0")
	t.Setenv("CRITICAL_UPDATE_AFTER", "2026-12-03T10:00:00Z")

	rec := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(rec)
	ctx.Request = httptest.NewRequest(http.MethodGet, "/config", nil)
	AppConfig(ctx)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	var got map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	want := map[string]string{
		"min_supported_version": "1.1.0",
		"latest_version":        "1.2.0",
		"critical_update_after": "2026-12-03T10:00:00Z",
	}
	for key, value := range want {
		if got[key] != value {
			t.Errorf("%s = %q, want %q", key, got[key], value)
		}
	}
}

// With nothing set, nobody is blocked or pushed: old defaults and no critical time.
func TestAppConfigDefaults(t *testing.T) {
	gin.SetMode(gin.TestMode)
	t.Setenv("MIN_APP_VERSION", "")
	t.Setenv("LATEST_APP_VERSION", "")
	t.Setenv("CRITICAL_UPDATE_AFTER", "")

	rec := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(rec)
	ctx.Request = httptest.NewRequest(http.MethodGet, "/config", nil)
	AppConfig(ctx)

	var got map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got["min_supported_version"] != "1.0.0" || got["latest_version"] != "1.0.0" || got["critical_update_after"] != "" {
		t.Fatalf("defaults = %v", got)
	}
}
