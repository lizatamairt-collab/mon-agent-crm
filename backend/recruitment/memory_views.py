import re

from rest_framework import serializers, viewsets
from rest_framework.exceptions import ValidationError

from .audit import log
from .models import MemoryItem
from .permissions import RolePermission

MAX_ITEMS = 30
# Garde-fou : pas de données personnelles (e-mail, téléphone) dans la mémoire
PERSONAL_DATA = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+|\+?\d(?:[\s.-]?\d){8,}")


class MemoryItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = MemoryItem
        fields = ("id", "content", "created_at", "updated_at")
        read_only_fields = ("created_at", "updated_at")

    def validate_content(self, value):
        value = " ".join(value.split())
        if not value:
            raise ValidationError("Le contenu est vide.")
        if PERSONAL_DATA.search(value):
            raise ValidationError("Ne mémorise pas de données personnelles (e-mail, téléphone).")
        return value


class MemoryItemViewSet(viewsets.ModelViewSet):
    serializer_class = MemoryItemSerializer
    permission_classes = [RolePermission]
    role_access = {"recruiter": "rcud", "admin": "rcud"}

    def get_queryset(self):
        # Mémoire strictement personnelle : jamais celle d'un autre utilisateur
        return MemoryItem.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        if self.get_queryset().count() >= MAX_ITEMS:
            raise ValidationError(f"Limite de {MAX_ITEMS} préférences atteinte : supprime-en une.")
        item = serializer.save(user=self.request.user)
        log(self.request.user, "memory.create", f"memory:{item.id}")

    def perform_destroy(self, instance):
        log(self.request.user, "memory.delete", f"memory:{instance.id}")
        instance.delete()