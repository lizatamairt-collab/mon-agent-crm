import time

from django.core.management.base import BaseCommand

from recruitment.models import CVVersion
from recruitment.services import process_cv


class Command(BaseCommand):
    help = "Analyse les CV en attente ou en échec (extraction + structuration)"

    def add_arguments(self, parser):
        parser.add_argument("--all", action="store_true", help="Refaire aussi les CV déjà analysés")
        parser.add_argument("--delay", type=int, default=5, help="Pause entre deux CV (secondes)")

    def handle(self, *args, **options):
        qs = CVVersion.objects.all()
        if not options["all"]:
            qs = qs.exclude(extraction_status=CVVersion.Extraction.DONE)
        for cv in qs:
            self.stdout.write(f"CV {cv.id} ({cv.candidate}) ...")
            process_cv(cv)
            self.stdout.write(f"  -> {cv.extraction_status}")
            time.sleep(options["delay"])