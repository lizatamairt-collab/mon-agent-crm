from django.contrib import admin
from django.urls import include, path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from recruitment.agent_views import AgentProxyView, application_overview, search_candidates
from recruitment.views import me, register

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/token/", TokenObtainPairView.as_view()),
    path("api/token/refresh/", TokenRefreshView.as_view()),
    path("api/register/", register),
    path("api/me/", me),
    path("api/agent/", AgentProxyView.as_view()),
    path("api/search/candidates/", search_candidates),
    path("api/overview/applications/<int:pk>/", application_overview),
    path("api/", include("recruitment.urls")),
]