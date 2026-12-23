from django.contrib.auth import get_user_model, password_validation
from rest_framework import serializers

from .models import (Application, AuditLog, CandidateProfile, CVVersion,
                     Interview, JobOffer, MatchResult)

from .permissions import role_of

User = get_user_model()


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    full_name = serializers.CharField(max_length=200)

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("Nom d'utilisateur déjà utilisé.")
        return value

    def validate_password(self, value):
        password_validation.validate_password(value)
        return value


class CandidateProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateProfile
        fields = "__all__"
        read_only_fields = ("user",)


class JobOfferSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobOffer
        fields = "__all__"
        read_only_fields = ("created_by", "created_at")


class CVVersionSerializer(serializers.ModelSerializer):
    class Meta:
        model = CVVersion
        fields = ("id", "candidate", "version", "file", "is_active",
                  "extraction_status", "extracted_data", "uploaded_at")
        read_only_fields = ("candidate", "version", "is_active",
                            "extraction_status", "extracted_data")
        extra_kwargs = {"file": {"write_only": True}}  # jamais d'URL publique
        validators = []

    def validate_file(self, f):
        if f.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("Fichier trop volumineux (5 Mo maximum).")
        head = f.read(5)
        f.seek(0)
        if head != b"%PDF-":
            raise serializers.ValidationError("Le fichier doit être un PDF.")
        return f


class ApplicationSerializer(serializers.ModelSerializer):
    offer_title = serializers.CharField(source="offer.title", read_only=True)
    candidate_name = serializers.CharField(source="candidate.full_name", read_only=True)

    class Meta:
        model = Application
        fields = "__all__"
        read_only_fields = ("candidate", "cv_version", "applied_at")
        validators = []


class MatchResultSerializer(serializers.ModelSerializer):
    class Meta:
        model = MatchResult
        fields = "__all__"
        read_only_fields = ("created_at",)


class InterviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = Interview
        fields = "__all__"
        read_only_fields = ("created_by", "created_at")

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        # Un candidat ne voit jamais les questions ni les réponses attendues
        if request is not None and role_of(request.user) == "candidate":
            data.pop("questions", None)
        return data


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = "__all__"