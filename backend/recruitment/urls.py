from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("offers", views.JobOfferViewSet, basename="offer")
router.register("profiles", views.CandidateProfileViewSet, basename="profile")
router.register("cv-versions", views.CVVersionViewSet, basename="cvversion")
router.register("applications", views.ApplicationViewSet, basename="application")
router.register("match-results", views.MatchResultViewSet, basename="matchresult")
router.register("interviews", views.InterviewViewSet, basename="interview")
router.register("audit-logs", views.AuditLogViewSet, basename="auditlog")

urlpatterns = router.urls