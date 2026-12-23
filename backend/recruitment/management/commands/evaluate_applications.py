import time

from django.core.management.base import BaseCommand

from recruitment.matching import MatchError, evaluate_application
from recruitment.models import Application


class Command(BaseCommand):
    help = "Évalue les candidatures (CV comparé à l'offre)"

    def add_arguments(self, parser):
        parser.add_argument("--offer", type=int, help="Limiter à une offre")
        parser.add_argument("--all", action="store_true", help="Refaire aussi les candidatures déjà évaluées")
        parser.add_argument("--delay", type=int, default=8, help="Pause entre deux évaluations (s)")

    def handle(self, *args, **options):
        qs = Application.objects.select_related("candidate", "offer", "cv_version")
        if options["offer"]:
            qs = qs.filter(offer_id=options["offer"])
        if not options["all"]:
            qs = qs.filter(matches__isnull=True)
        for app in qs.distinct():
            self.stdout.write(f"{app.candidate} -> {app.offer} ...")
            try:
                match = evaluate_application(app)
                self.stdout.write(self.style.SUCCESS(f"  score {match.score}/100"))
            except MatchError as exc:
                self.stdout.write(self.style.ERROR(f"  échec : {exc}"))
            time.sleep(options["delay"])