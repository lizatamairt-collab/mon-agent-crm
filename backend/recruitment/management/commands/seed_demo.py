from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from fpdf import FPDF

from recruitment.models import Application, CandidateProfile, CVVersion, JobOffer

User = get_user_model()
PASSWORD = "Demo2026!Pass"

OFFERS = [
    {
        "title": "Développeur Django junior",
        "description": "Développement backend d'une application web avec Python et Django.",
        "required_skills": ["Python", "Django"],
        "nice_to_have_skills": ["PostgreSQL", "Git", "API REST"],
        "min_experience_months": 3,
        "language_required": "Anglais",
    },
    {
        "title": "Data Analyst",
        "description": "Analyse de données, tableaux de bord et reporting.",
        "required_skills": ["SQL", "Excel", "Python"],
        "nice_to_have_skills": ["Statistiques", "Power BI", "pandas"],
        "min_experience_months": 3,
        "language_required": "Anglais",
    },
    {
        "title": "Ingénieur DevOps",
        "description": "Déploiement, conteneurs et automatisation des pipelines.",
        "required_skills": ["Linux", "Docker", "CI/CD"],
        "nice_to_have_skills": ["AWS", "Git"],
        "min_experience_months": 12,
        "language_required": "Anglais",
    },
]

CANDIDATES = [
    {
        "username": "demo_sara", "name": "Sara Benali", "offers": [0],
        "headline": "Développeuse web junior",
        "education": "Master Informatique, Université de Tizi Ouzou, 2023-2025",
        "experience": ["Stage de six mois en développement web avec Python, Django et PostgreSQL, société Webtech, 2025"],
        "projects": ["API REST de gestion de bibliothèque avec Django REST Framework et PostgreSQL",
                     "Site e-commerce développé avec Django, versionné avec Git et GitHub"],
        "skills": ["Python", "Django", "PostgreSQL", "Git", "API REST", "HTML", "CSS"],
        "languages": ["Français : courant", "Anglais : niveau intermédiaire", "Arabe : langue maternelle"],
    },
    {
        "username": "demo_karim", "name": "Karim Haddad", "offers": [0, 1],
        "headline": "Développeur Python",
        "education": "Licence Informatique, Université de Béjaïa, 2022-2025",
        "experience": ["Stage de trois mois en analyse de données avec Python et SQL, 2024"],
        "projects": ["Scripts Python d'import de données vers PostgreSQL",
                     "Application Flask de suivi de stock (projet de fin de licence)"],
        "skills": ["Python", "PostgreSQL", "SQL", "Flask", "Git"],
        "languages": ["Français : courant", "Anglais : bon niveau"],
    },
    {
        "username": "demo_yacine", "name": "Yacine Mebarki", "offers": [0],
        "headline": "Étudiant en informatique",
        "education": "Licence Informatique, 2023-2026 (en cours)",
        "experience": ["Aucune expérience professionnelle"],
        "projects": ["Site web statique réalisé avec HTML, CSS et JavaScript"],
        "skills": ["HTML", "CSS", "JavaScript", "Python (bases vues en cours)"],
        "languages": ["Français : courant", "Anglais : débutant"],
    },
    {
        "username": "demo_lina", "name": "Lina Amrani", "offers": [0, 1],
        "headline": "Ingénieure logiciel junior",
        "education": "Ingénieur en informatique, ESI Alger, 2020-2025",
        "experience": ["Stage de développement web de quatre mois avec Python, Django et PostgreSQL, 2024"],
        "projects": ["Plateforme de gestion de stages avec Django, PostgreSQL et une API REST"],
        "skills": ["Python", "Django", "PostgreSQL", "API REST", "Git"],
        "languages": ["Français : courant", "Anglais : bon niveau"],
    },
    {
        "username": "demo_amine", "name": "Amine Cherif", "offers": [1],
        "headline": "Analyste de données",
        "education": "Master Statistique et informatique décisionnelle, 2022-2024",
        "experience": ["Stage de six mois : nettoyage de données, tableaux de bord Power BI et requêtes SQL, 2024"],
        "projects": ["Tableau de bord Power BI des ventes",
                     "Analyse statistique avec Python et pandas"],
        "skills": ["SQL", "Excel", "Power BI", "Python", "pandas", "Statistiques"],
        "languages": ["Français : courant", "Anglais : courant"],
    },
    {
        "username": "demo_nadia", "name": "Nadia Ouali", "offers": [1],
        "headline": "Data analyst junior",
        "education": "Licence Mathématiques appliquées, 2021-2024",
        "experience": ["Stage de deux mois en saisie et analyse de données avec Excel, 2023"],
        "projects": ["Étude statistique avec Python (pandas, matplotlib)"],
        "skills": ["Excel", "SQL", "Python", "matplotlib", "Statistiques"],
        "languages": ["Français : courant", "Anglais : intermédiaire"],
    },
    {
        "username": "demo_mehdi", "name": "Mehdi Saidi", "offers": [2],
        "headline": "Ingénieur DevOps",
        "education": "Ingénieur Réseaux et Systèmes, 2019-2024",
        "experience": ["Ingénieur DevOps pendant deux ans : pipelines CI/CD GitLab, conteneurs Docker, déploiement sur AWS, administration Linux, 2022-2024"],
        "projects": ["Automatisation du déploiement d'une application web avec Docker et GitHub Actions"],
        "skills": ["Linux", "Docker", "CI/CD", "AWS", "Git", "Bash"],
        "languages": ["Français : courant", "Anglais : bon niveau"],
    },
    {
        "username": "demo_samir", "name": "Samir Boudiaf", "offers": [2],
        "headline": "Administrateur systèmes",
        "education": "Licence Systèmes informatiques, 2020-2023",
        "experience": ["Technicien système pendant un an : administration de serveurs Linux, sauvegardes et supervision, 2023-2024"],
        "projects": ["Mise en place d'un serveur web Nginx sur Linux"],
        "skills": ["Linux", "Bash", "Nginx", "Git", "Docker (notions)"],
        "languages": ["Français : courant", "Anglais : intermédiaire"],
    },
    {
        "username": "demo_ines", "name": "Inès Khelifi", "offers": [0],
        "headline": "Développeuse Java",
        "education": "Master Génie logiciel, 2022-2024",
        "experience": ["Stage de quatre mois en développement Java avec Spring Boot, 2024"],
        "projects": ["API REST de réservation avec Spring Boot et MySQL"],
        "skills": ["Java", "Spring Boot", "MySQL", "API REST", "Git"],
        "languages": ["Français : courant", "Anglais : bon niveau"],
    },
    {
        "username": "demo_rania", "name": "Rania Messaoudi", "offers": [0],
        "headline": "Développeuse front-end",
        "education": "Licence Informatique, 2021-2024",
        "experience": ["Stage de trois mois en développement front-end avec React, 2024"],
        "projects": ["Application de suivi de tâches avec React et TypeScript"],
        "skills": ["React", "TypeScript", "HTML", "CSS", "Git"],
        "languages": ["Français : courant", "Anglais : intermédiaire"],
    },
]


def build_pdf(c) -> bytes:
    pdf = FPDF()
    pdf.set_margins(15, 15, 15)
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, c["name"], new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 11)
    pdf.multi_cell(0, 6, c["headline"], new_x="LMARGIN", new_y="NEXT")
    sections = [
        ("FORMATION", [c["education"]]),
        ("EXPERIENCE", c["experience"]),
        ("PROJETS", c["projects"]),
        ("COMPETENCES", [", ".join(c["skills"])]),
        ("LANGUES", c["languages"]),
    ]
    for title, lines in sections:
        pdf.ln(3)
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, title, new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 11)
        for line in lines:
            pdf.multi_cell(0, 6, "- " + line, new_x="LMARGIN", new_y="NEXT")
    return bytes(pdf.output())


class Command(BaseCommand):
    help = "Crée des données de démonstration : offres, candidats, CV PDF, candidatures"

    def _user(self, username, group):
        user, created = User.objects.get_or_create(
            username=username, defaults={"email": f"{username}@demo.local"}
        )
        if created:
            user.set_password(PASSWORD)
            user.save()
        user.groups.add(group)
        return user

    def handle(self, *args, **options):
        groups = {n: Group.objects.get_or_create(name=n)[0]
                  for n in ("Candidate", "Recruiter", "Admin")}
        admin = self._user("admin_demo", groups["Admin"])
        self._user("recruiter_demo", groups["Recruiter"])

        offers = []
        for data in OFFERS:
            defaults = {k: v for k, v in data.items() if k != "title"}
            offer, _ = JobOffer.objects.get_or_create(
                title=data["title"], defaults={**defaults, "created_by": admin}
            )
            offers.append(offer)

        for c in CANDIDATES:
            user = self._user(c["username"], groups["Candidate"])
            profile, _ = CandidateProfile.objects.get_or_create(
                user=user, defaults={"full_name": c["name"]}
            )
            if not profile.cv_versions.exists():
                cv = CVVersion(candidate=profile, version=1)
                cv.file.save("cv.pdf", ContentFile(build_pdf(c)), save=True)
            cv = profile.cv_versions.filter(is_active=True).first()
            for index in c["offers"]:
                Application.objects.get_or_create(
                    candidate=profile, offer=offers[index], defaults={"cv_version": cv}
                )

        self.stdout.write(self.style.SUCCESS(
            f"Données créées. Mot de passe des comptes demo_*, admin_demo et recruiter_demo : {PASSWORD}"
        ))