package routes

import (
	"github.com/gin-gonic/gin"
	"trainernearme/controllers"
	"trainernearme/middlewares"
)

func RegisterProgressRoutes(router *gin.Engine) {
	progressController := controllers.NewProgressController()

	protected := router.Group("/progress").Use(middlewares.AuthMiddleware())

	protected.GET("/:trainee_id", middlewares.EnforceTraineeAccess("trainee_id"), progressController.GetProgress)
	protected.POST("", progressController.AddWeightProgress)
	protected.GET("/:trainee_id/summary", middlewares.EnforceTraineeAccess("trainee_id"), progressController.GetSummary)
	protected.GET("/:trainee_id/compare", middlewares.EnforceTraineeAccess("trainee_id"), progressController.Compare)
}
