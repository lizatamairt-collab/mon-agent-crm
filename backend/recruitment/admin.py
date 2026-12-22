from django.contrib import admin

from .models import (Application, AuditLog, CandidateProfile, CVVersion,
                     Interview, JobOffer, MatchResult)

admin.site.register([CandidateProfile, JobOffer, CVVersion, Application,
                     MatchResult, Interview, AuditLog])