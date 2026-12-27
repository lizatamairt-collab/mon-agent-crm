import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator
from django.db import models

User = settings.AUTH_USER_MODEL


class CandidateProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="candidate_profile")
    full_name = models.CharField(max_length=200, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    education = models.TextField(blank=True)
    skills = models.JSONField(default=list, blank=True)
    experiences = models.JSONField(default=list, blank=True)
    projects = models.JSONField(default=list, blank=True)
    languages = models.JSONField(default=list, blank=True)

    def __str__(self):
        return self.full_name or self.user.username


class JobOffer(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Ouverte"
        CLOSED = "closed", "Fermée"

    title = models.CharField(max_length=200)
    description = models.TextField()
    required_skills = models.JSONField(default=list)       # critères obligatoires
    nice_to_have_skills = models.JSONField(default=list)   # critères souhaités
    min_experience_months = models.PositiveIntegerField(default=0)
    language_required = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN)
    created_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title


def cv_upload_path(instance, filename):
    # Nom aléatoire : non devinable, le nom d'origine n'est pas conservé
    return f"cvs/candidate_{instance.candidate_id}/{uuid.uuid4().hex}.pdf"


class CVVersion(models.Model):
    class Extraction(models.TextChoices):
        PENDING = "pending", "En attente"
        DONE = "done", "Terminée"
        FAILED = "failed", "Échec"

    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="cv_versions")
    version = models.PositiveIntegerField()
    file = models.FileField(upload_to=cv_upload_path)
    is_active = models.BooleanField(default=True)
    extraction_status = models.CharField(max_length=10, choices=Extraction.choices, default=Extraction.PENDING)
    extracted_text = models.TextField(blank=True)
    extracted_data = models.JSONField(default=dict, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("candidate", "version")
        ordering = ["-version"]


class Application(models.Model):
    class Status(models.TextChoices):
        RECEIVED = "received", "Reçue"
        UNDER_REVIEW = "under_review", "En cours d'étude"
        SHORTLISTED = "shortlisted", "Présélectionnée"
        INTERVIEW = "interview_scheduled", "Entretien planifié"
        REJECTED = "rejected", "Refusée"
        ACCEPTED = "accepted", "Acceptée"

    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="applications")
    offer = models.ForeignKey(JobOffer, on_delete=models.CASCADE, related_name="applications")
    cv_version = models.ForeignKey(CVVersion, on_delete=models.PROTECT, related_name="applications")
    status = models.CharField(max_length=25, choices=Status.choices, default=Status.RECEIVED)
    applied_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("candidate", "offer")


class MatchResult(models.Model):
    """Un résultat par candidature, avec la version du CV analysée."""
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="matches")
    cv_version = models.ForeignKey(CVVersion, on_delete=models.CASCADE, related_name="+")
    score = models.PositiveSmallIntegerField(validators=[MaxValueValidator(100)])
    # [{"criterion": "Django", "status": "present|partial|missing", "evidence": "..."}]
    criteria = models.JSONField(default=list)
    summary = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class Interview(models.Model):
    class Status(models.TextChoices):
        PROPOSED = "proposed", "Proposé"
        CONFIRMED = "confirmed", "Confirmé"
        CANCELLED = "cancelled", "Annulé"

    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="interviews")
    scheduled_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PROPOSED)
    questions = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)


class AuditLog(models.Model):
    """Historique des actions sensibles."""
    user = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    action = models.CharField(max_length=100)
    target = models.CharField(max_length=100)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]




class PendingAction(models.Model):
    """Action sensible proposée par l'agent, exécutée seulement après confirmation humaine."""

    class Type(models.TextChoices):
        CHANGE_STATUS = "change_status", "Changer le statut"
        SCHEDULE_INTERVIEW = "schedule_interview", "Planifier un entretien"
        REJECT = "reject", "Refuser la candidature"

    class Status(models.TextChoices):
        PENDING = "pending", "En attente"
        CONFIRMED = "confirmed", "Confirmée"
        CANCELLED = "cancelled", "Annulée"

    requested_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="pending_actions")
    action_type = models.CharField(max_length=30, choices=Type.choices)
    payload = models.JSONField(default=dict)
    summary = models.TextField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    result = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at"]



class MemoryItem(models.Model):
    """Préférence durable d'un recruteur, séparée par utilisateur."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="memories")
    content = models.CharField(max_length=300)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]




class ScoringConfig(models.Model):
    """Pondérations de la grille de score (une seule ligne, modifiable par l'administrateur)."""
    required = models.PositiveSmallIntegerField(default=40)
    nice = models.PositiveSmallIntegerField(default=20)
    experience = models.PositiveSmallIntegerField(default=25)
    education = models.PositiveSmallIntegerField(default=15)
    updated_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def current(cls):
        config, _ = cls.objects.get_or_create(pk=1)
        return config

    def weights(self):
        return {
            "required": self.required,
            "nice": self.nice,
            "experience": self.experience,
            "education": self.education,
        }





class CVPassage(models.Model):
    """Passage d'un CV, indexé pour la recherche (RAG)."""
    cv_version = models.ForeignKey(CVVersion, on_delete=models.CASCADE, related_name="passages")
    position = models.PositiveIntegerField()
    text = models.TextField()
    embedding = models.JSONField(null=True, blank=True)
    embedding_model = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ["cv_version_id", "position"]




class AssistantSettings(models.Model):
    """Personnalisation de l'assistant, propre à chaque utilisateur."""
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="assistant_settings")
    name = models.CharField(max_length=30, default="Ava")
    persona = models.CharField(max_length=30, blank=True)
    tone = models.CharField(max_length=20, default="professionnel")
    language = models.CharField(max_length=2, default="fr")
    updated_at = models.DateTimeField(auto_now=True)


class ProfileMatch(models.Model):
    """Évaluation d'un profil pour une offre, même sans candidature (vue par candidat, repérage)."""
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name="profile_matches")
    offer = models.ForeignKey(JobOffer, on_delete=models.CASCADE, related_name="profile_matches")
    cv_version = models.ForeignKey(CVVersion, on_delete=models.CASCADE, related_name="+")
    score = models.PositiveSmallIntegerField(validators=[MaxValueValidator(100)])
    criteria = models.JSONField(default=list)
    summary = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]