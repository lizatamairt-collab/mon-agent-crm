| Requête | anonyme | candidat A | candidat B | recruteur | admin |
|---|---|---|---|---|---|
| `GET /api/me/` | 401 | 200 | 200 | 200 | 200 |
| `GET /api/offers/` | 401 | 200 | 200 | 200 | 200 |
| `POST /api/offers/` | 401 | 403 | 403 | 403 | 400 |
| `GET /api/profiles/` | 401 | 200 | 200 | 200 | 200 |
| `GET /api/profiles/2/` | 401 | 200 | 404 | 200 | 200 |
| `GET /api/cv-versions/` | 401 | 200 | 200 | 200 | 200 |
| `GET /api/cv-versions/11/` | 401 | 200 | 404 | 200 | 200 |
| `GET /api/applications/` | 401 | 200 | 200 | 200 | 200 |
| `GET /api/applications/1/` | 401 | 200 | 404 | 200 | 200 |
| `PATCH /api/applications/1/` | 401 | 403 | 403 | non testé | non testé |
| `POST /api/applications/1/evaluate/` | 401 | 403 | 403 | non testé | non testé |
| `GET /api/applications/ranking/?offer=1` | 401 | 403 | 403 | 200 | 200 |
| `GET /api/overview/applications/1/` | 401 | 403 | 403 | 200 | 200 |
| `GET /api/search/candidates/?q=python` | 401 | 403 | 403 | 200 | 200 |
| `POST /api/rag/search/` | 401 | 403 | 403 | 400 | 400 |
| `GET /api/match-results/` | 401 | 403 | 403 | 200 | 200 |
| `GET /api/interviews/` | 401 | 200 | 200 | 200 | 200 |
| `POST /api/interviews/` | 401 | 403 | 403 | 400 | 400 |
| `GET /api/pending-actions/` | 401 | 403 | 403 | 200 | 200 |
| `POST /api/pending-actions/` | 401 | 403 | 403 | 400 | 400 |
| `GET /api/memories/` | 401 | 403 | 403 | 200 | 200 |
| `POST /api/memories/` | 401 | 403 | 403 | 400 | 400 |
| `GET /api/audit-logs/` | 401 | 403 | 403 | 403 | 200 |
| `GET /api/admin/users/` | 401 | 403 | 403 | 403 | 200 |
| `POST /api/admin/users/` | 401 | 403 | 403 | 403 | 400 |
| `DELETE /api/admin/users/4/` | 401 | 403 | 403 | 403 | non testé |
| `GET /api/admin/stats/` | 401 | 403 | 403 | 403 | 200 |
| `GET /api/admin/audit/` | 401 | 403 | 403 | 403 | 200 |
| `GET /api/admin/scoring/` | 401 | 403 | 403 | 403 | 200 |
| `PUT /api/admin/scoring/` | 401 | 403 | 403 | 403 | 400 |
| `POST /api/admin/scoring/recompute/` | 401 | 403 | 403 | 403 | non testé |
