package controllers

import (
	"net/http"
	"os"
	"strings"
	"trainernearme/services"

	"github.com/gin-gonic/gin"
)

type AccountController struct {
	service *services.AccountService
	solo    *services.SoloService
}

func NewAccountController() *AccountController {
	return &AccountController{service: services.NewAccountService(), solo: services.NewSoloService()}
}

// DeleteAccount permanently deletes the signed-in account. The body must contain
// {"confirm": "DELETE"} so a stray request cannot wipe an account.
func (ctrl *AccountController) DeleteAccount(c *gin.Context) {
	var body struct {
		Confirm string `json:"confirm" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.Confirm != "DELETE" {
		c.JSON(http.StatusBadRequest, gin.H{"error": gin.H{"code": "confirmation_required", "message": `send {"confirm":"DELETE"} to delete your account`}})
		return
	}
	if err := ctrl.service.DeleteAccount(principal(c)); err != nil {
		respondError(c, err, "delete_failed")
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "account deleted"})
}

// StartSolo gives the signed-in client their own record, so they can train without a coach.
func (ctrl *AccountController) StartSolo(c *gin.Context) {
	user, err := ctrl.solo.Start(principal(c))
	if err != nil {
		respondError(c, err, "start_failed")
		return
	}
	c.JSON(http.StatusOK, user)
}

// LeaveCoach unlinks the signed-in client from their coach.
func (ctrl *AccountController) LeaveCoach(c *gin.Context) {
	if err := ctrl.service.LeaveCoach(principal(c)); err != nil {
		respondError(c, err, "leave_failed")
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "you have left your coach"})
}

// AppConfig tells the app which versions are supported, so old builds can show a
// "please update" screen before a breaking change, newer store versions are offered, and
// critical patches install at once. Public, no auth.
func AppConfig(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"min_supported_version": envOr("MIN_APP_VERSION", "1.0.0"),
		"latest_version":        envOr("LATEST_APP_VERSION", "1.0.0"),
		// Patches published after this time are critical for phones running older code.
		"critical_update_after": envOr("CRITICAL_UPDATE_AFTER", ""),
	})
}

func envOr(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}
