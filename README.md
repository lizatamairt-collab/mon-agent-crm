This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


# Recrutement intelligent : agent IA sur une application métier

Application de recrutement assistée par un agent IA (thème 2).
Candidats, recruteurs et administrateurs ont des droits différents, contrôlés par Django.
L'agent propose, Django vérifie et exécute, l'humain confirme les actions sensibles.

## Architecture
Next.js (interface, BFF) → Django REST (auth JWT, rôles, règles métier, PostgreSQL)
→ FastAPI + LangGraph (agent, extraction des CV, recherche, LLM).
Le service agent n'écrit jamais dans la base.

## Prérequis
Node.js 20+, Python 3.12 à 3.14, PostgreSQL, une clé API Groq (ou autre fournisseur via LiteLLM).

## Installation
1. `npm install` à la racine, puis copier `.env.example` vers `.env.local`.
2. `agent/` : créer un environnement virtuel, `pip install -r requirements.txt`, copier `.env.example` vers `.env`.
3. `backend/` : idem, créer la base PostgreSQL, renseigner `.env`.
4. `python manage.py migrate`, `create_groups`, `createsuperuser`.
5. Données de démonstration : `seed_demo`, `extract_cvs`, `index_cvs`, `evaluate_applications`.

## Lancement (3 terminaux)
- `backend` : `python manage.py runserver 8001`
- `agent` : `uvicorn main:app --reload --port 8000`
- racine : `npm run dev`, puis http://localhost:3000

## Comptes de démonstration
Mot de passe : `Demo2026!Pass`. Candidate : `demo_sara`. Recruteur : `recruiter_demo`. Administrateur : `admin_demo`.

## Tests
`python manage.py check_permissions --md permissions_matrix.md`

## Limites connues
Voir le rapport : PDF scannés non gérés (pas d'OCR), mémoire de conversation en mémoire vive,
limites de débit des modèles gratuits, e-mails affichés en console en développement.