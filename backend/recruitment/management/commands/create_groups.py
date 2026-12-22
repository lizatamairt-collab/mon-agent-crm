from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Crée les groupes Candidate, Recruiter et Admin"

    def handle(self, *args, **options):
        for name in ["Candidate", "Recruiter", "Admin"]:
            _, created = Group.objects.get_or_create(name=name)
            self.stdout.write(f"{name} : {'créé' if created else 'existe déjà'}")