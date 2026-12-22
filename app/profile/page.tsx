"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Extracted = {
  skills?: { name: string }[];
  experiences?: { title: string; organization: string; duration: string }[];
  projects?: { name: string; technologies: string[] }[];
  education?: { degree: string; institution: string; years: string }[];
  languages?: { name: string; level: string }[];
  dropped?: number;
  error?: string;
};

type CV = {
  id: number;
  version: number;
  is_active: boolean;
  uploaded_at: string;
  extraction_status: "pending" | "done" | "failed";
  extracted_data: Extracted;
};

type Profile = { id: number; full_name: string; skills: string[]; education: string };

const STATUS_LABEL = {
  pending: "Analyse en attente",
  done: "Analyse terminée",
  failed: "Analyse échouée",
};

export default function ProfilePage() {
  const [role, setRole] = useState("");
  const [cvs, setCvs] = useState<CV[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [skillsText, setSkillsText] = useState("");
  const [education, setEducation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const me = await fetch("/api/django/me");
    if (me.status === 401) return setMessage("Non connecté : va sur /login");
    const { role } = await me.json();
    setRole(role);
    if (role !== "candidate") return;
    setCvs(await (await fetch("/api/django/cv-versions")).json());
    const profiles: Profile[] = await (await fetch("/api/django/profiles")).json();
    if (profiles[0]) {
      setProfile(profiles[0]);
      setSkillsText(profiles[0].skills.join(", "));
      setEducation(profiles[0].education);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage("Dépôt et analyse du CV en cours (quelques secondes)...");
    const data = new FormData();
    data.append("file", file);
    const res = await fetch("/api/django/cv-versions", { method: "POST", body: data });
    setMessage(res.ok ? "CV déposé et analysé." : JSON.stringify(await res.json()));
    e.target.value = "";
    setBusy(false);
    load();
  }

  async function post(path: string, okMessage: string) {
    setBusy(true);
    const res = await fetch(path, { method: "POST" });
    setMessage(res.ok ? okMessage : JSON.stringify(await res.json()));
    setBusy(false);
    load();
  }

  async function saveProfile() {
    if (!profile) return;
    const res = await fetch(`/api/django/profiles/${profile.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        skills: skillsText.split(",").map((s) => s.trim()).filter(Boolean),
        education,
      }),
    });
    setMessage(res.ok ? "Profil enregistré." : JSON.stringify(await res.json()));
    load();
  }

  if (role && role !== "candidate") {
    return <p>Cette page est réservée aux candidats.</p>;
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Mon profil et mon CV</h2>

      <label className="block">
        <span className="mb-2 block text-sm">
          Déposer ou remplacer mon CV (PDF avec texte, 5 Mo max)
        </span>
        <input type="file" accept="application/pdf" onChange={upload} disabled={busy} />
      </label>
      {message && <p className="text-sm">{message}</p>}

      <ul className="space-y-4">
        {cvs.map((cv) => (
          <li key={cv.id} className="space-y-2 rounded-lg border p-4">
            <div className="flex flex-wrap items-center gap-3">
              <strong>
                Version {cv.version}
                {cv.is_active && " (active)"}
              </strong>
              <span className="text-sm">
                {new Date(cv.uploaded_at).toLocaleDateString("fr-FR")} ·{" "}
                {STATUS_LABEL[cv.extraction_status]}
              </span>
              <a href={`/api/django/cv-versions/${cv.id}/download`}>
                <Button variant="outline" size="sm">Télécharger</Button>
              </a>
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() =>
                  post(`/api/django/cv-versions/${cv.id}/reextract`, "Analyse relancée.")
                }
              >
                Relancer l&apos;analyse
              </Button>
              {cv.extraction_status === "done" && (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    post(
                      `/api/django/cv-versions/${cv.id}/apply-to-profile`,
                      "Informations appliquées à ton profil.",
                    )
                  }
                >
                  Utiliser pour mon profil
                </Button>
              )}
            </div>

            {cv.extraction_status === "failed" && (
              <p className="text-sm text-red-600">{cv.extracted_data.error}</p>
            )}

            {cv.extraction_status === "done" && (
              <div className="space-y-1 text-sm">
                <p>
                  <strong>Compétences :</strong>{" "}
                  {cv.extracted_data.skills?.map((s) => s.name).join(", ") || "aucune"}
                </p>
                <p>
                  <strong>Expériences :</strong>{" "}
                  {cv.extracted_data.experiences
                    ?.map((e) => `${e.title}${e.duration ? ` (${e.duration})` : ""}`)
                    .join(" ; ") || "aucune"}
                </p>
                <p>
                  <strong>Projets :</strong>{" "}
                  {cv.extracted_data.projects?.map((p) => p.name).join(" ; ") || "aucun"}
                </p>
                <p>
                  <strong>Formation :</strong>{" "}
                  {cv.extracted_data.education
                    ?.map((e) => `${e.degree} ${e.years}`)
                    .join(" ; ") || "aucune"}
                </p>
                <p>
                  <strong>Langues :</strong>{" "}
                  {cv.extracted_data.languages
                    ?.map((l) => `${l.name}${l.level ? ` (${l.level})` : ""}`)
                    .join(", ") || "aucune"}
                </p>
                {!!cv.extracted_data.dropped && (
                  <p className="text-xs text-gray-500">
                    {cv.extracted_data.dropped} élément(s) ignoré(s) faute de preuve dans le CV.
                  </p>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {profile && (
        <div className="space-y-3 rounded-lg border p-4">
          <h3 className="font-semibold">Mes informations ({profile.full_name})</h3>
          <label className="block text-sm">
            Compétences (séparées par des virgules)
            <textarea
              className="mt-1 w-full rounded-md border p-2"
              rows={2}
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            Formation
            <textarea
              className="mt-1 w-full rounded-md border p-2"
              rows={3}
              value={education}
              onChange={(e) => setEducation(e.target.value)}
            />
          </label>
          <Button onClick={saveProfile}>Enregistrer mon profil</Button>
        </div>
      )}
    </div>
  );
}