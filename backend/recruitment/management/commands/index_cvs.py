import time

from django.core.management.base import BaseCommand

from recruitment.models import CVVersion
from recruitment.rag import index_cv


class Command(BaseCommand):
    help = "Indexe les CV actifs pour la recherche (découpage en passages et embeddings éventuels)"

    def add_arguments(self, parser):
        parser.add_argument("--all", action="store_true", help="Réindexer aussi les CV déjà indexés")

    def handle(self, *args, **options):
        qs = CVVersion.objects.filter(extraction_status="done", is_active=True)
        if not options["all"]:
            qs = qs.filter(passages__isnull=True)
        for cv in qs.distinct():
            count = index_cv(cv)
            self.stdout.write(f"{cv.candidate} : {count} passage(s)")
            time.sleep(1)  # ménage la limite du fournisseur d'embeddings