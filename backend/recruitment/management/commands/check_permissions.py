from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from rest_framework.test import APIClient

from recruitment.models import Application, JobOffer

COLUMNS = ["anonyme", "candidat A", "candidat B", "recruteur", "admin"]
SAME = "same"


def R(method, path, anon, cand, rec, adm, data=None, cand_b=SAME):
    """Une ligne : codes attendus par colonne (None = non testé)."""
    return method, path, data, [anon, cand, cand if cand_b == SAME else cand_b, rec, adm]


class Command(BaseCommand):
    help = "Vérifie la matrice des permissions avec des requêtes sans effet de bord"

    def add_arguments(self, parser):
        parser.add_argument("--md", help="Écrit aussi la matrice dans un fichier Markdown")

    def handle(self, *args, **options):
        User = get_user_model()
        names = {"candidat A": "demo_sara", "candidat B": "demo_karim",
                 "recruteur": "recruiter_demo", "admin": "admin_demo"}
        users = {}
        for column, username in names.items():
            user = User.objects.filter(username=username).first()
            if user is None:
                raise CommandError(f"Compte {username} introuvable : lance seed_demo.")
            users[column] = user

        profile = users["candidat A"].candidate_profile
        offer = JobOffer.objects.first()
        app = Application.objects.filter(candidate=profile).first()
        cv = profile.cv_versions.first()
        if not (offer and app and cv):
            raise CommandError("Données de démonstration manquantes : lance seed_demo.")

        rows = [
            R("GET", "/api/me/", 401, 200, 200, 200),
            R("GET", "/api/offers/", 401, 200, 200, 200),
            R("POST", "/api/offers/", 401, 403, 403, 400, data={}),
            R("GET", "/api/profiles/", 401, 200, 200, 200),
            R("GET", f"/api/profiles/{profile.id}/", 401, 200, 200, 200, cand_b=404),
            R("GET", "/api/cv-versions/", 401, 200, 200, 200),
            R("GET", f"/api/cv-versions/{cv.id}/", 401, 200, 200, 200, cand_b=404),
            R("GET", "/api/applications/", 401, 200, 200, 200),
            R("GET", f"/api/applications/{app.id}/", 401, 200, 200, 200, cand_b=404),
            R("PATCH", f"/api/applications/{app.id}/", 401, 403, None, None, data={"status": "received"}),
            R("POST", f"/api/applications/{app.id}/evaluate/", 401, 403, None, None),
            R("GET", f"/api/applications/ranking/?offer={offer.id}", 401, 403, 200, 200),
            R("GET", f"/api/overview/applications/{app.id}/", 401, 403, 200, 200),
            R("GET", "/api/search/candidates/?q=python", 401, 403, 200, 200),
            R("POST", "/api/rag/search/", 401, 403, 400, 400, data={}),
            R("GET", "/api/match-results/", 401, 403, 200, 200),
            R("GET", "/api/interviews/", 401, 200, 200, 200),
            R("POST", "/api/interviews/", 401, 403, 400, 400, data={}),
            R("GET", "/api/pending-actions/", 401, 403, 200, 200),
            R("POST", "/api/pending-actions/", 401, 403, 400, 400, data={}),
            R("GET", "/api/memories/", 401, 403, 200, 200),
            R("POST", "/api/memories/", 401, 403, 400, 400, data={}),
            R("GET", "/api/audit-logs/", 401, 403, 403, 200),
            R("GET", "/api/admin/users/", 401, 403, 403, 200),
            R("POST", "/api/admin/users/", 401, 403, 403, 400, data={}),
            R("DELETE", f"/api/admin/users/{users['admin'].id}/", 401, 403, 403, None),
            R("GET", "/api/admin/stats/", 401, 403, 403, 200),
            R("GET", "/api/admin/audit/", 401, 403, 403, 200),
            R("GET", "/api/admin/scoring/", 401, 403, 403, 200),
            R("PUT", "/api/admin/scoring/", 401, 403, 403, 400, data={}),
            R("POST", "/api/admin/scoring/recompute/", 401, 403, 403, None),
        ]

        clients = []
        for column in COLUMNS:
            client = APIClient()
            if column in users:
                client.force_authenticate(user=users[column])
            clients.append(client)

        failures, total = 0, 0
        lines = [f"{'Requête':<58}" + "".join(f"{c:<13}" for c in COLUMNS)]
        markdown = ["| Requête | " + " | ".join(COLUMNS) + " |", "|---|" + "---|" * len(COLUMNS)]

        for method, path, data, expected in rows:
            cells, md_cells = [], []
            for client, want in zip(clients, expected):
                if want is None:
                    cells.append("—")
                    md_cells.append("non testé")
                    continue
                kwargs = {"format": "json"} if method in ("POST", "PUT", "PATCH") else {}
                got = getattr(client, method.lower())(path, data, **kwargs).status_code
                total += 1
                if got == want:
                    cells.append(f"{got} OK")
                    md_cells.append(str(got))
                else:
                    failures += 1
                    cells.append(f"{got} != {want}")
                    md_cells.append(f"{got} (attendu {want})")
            label = f"{method} {path}"[:56]
            lines.append(f"{label:<58}" + "".join(f"{c:<13}" for c in cells))
            markdown.append(f"| `{method} {path}` | " + " | ".join(md_cells) + " |")

        self.stdout.write("\n".join(lines))
        if options["md"]:
            with open(options["md"], "w", encoding="utf-8") as f:
                f.write("\n".join(markdown) + "\n")
            self.stdout.write(f"Matrice écrite dans {options['md']}")
        if failures:
            self.stdout.write(self.style.ERROR(f"{failures} écart(s) sur {total} vérifications."))
        else:
            self.stdout.write(self.style.SUCCESS(f"{total} vérifications conformes."))