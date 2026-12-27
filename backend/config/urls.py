from django.contrib import admin
from django.urls import include, path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from recruitment.admin_views import (admin_stats, audit_feed, recompute_scores,
                                     scoring_config)
from recruitment.agent_views import AgentProxyView, application_overview, search_candidates
from recruitment.assistant_views import assistant_settings
from recruitment.rag_views import rag_search
from recruitment.views import me, register

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/token/", TokenObtainPairView.as_view()),
    path("api/token/refresh/", TokenRefreshView.as_view()),
    path("api/register/", register),
    path("api/me/", me),
    path("api/assistant-settings/", assistant_settings),
    path("api/agent/", AgentProxyView.as_view()),
    path("api/search/candidates/", search_candidates),
    path("api/rag/search/", rag_search),
    path("api/overview/applications/<int:pk>/", application_overview),
    path("api/admin/stats/", admin_stats),
    path("api/admin/audit/", audit_feed),
    path("api/admin/scoring/", scoring_config),
    path("api/admin/scoring/recompute/", recompute_scores),
    path("api/", include("recruitment.urls")),
]