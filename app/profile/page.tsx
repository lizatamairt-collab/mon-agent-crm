"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, errorText } from "@/components/kit";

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

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

export default function ProfilePage() {
  const [role, setRole] = useState("");
  const [guest, setGuest] = useState(false);
  const [cvs, setCvs] = useState<CV[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [skillsText, setSkillsText] = useState("");
  const [education, setEducation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const me = await fetch("/api/django/me");
    if (me.status === 401) return setGuest(true);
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
    setMessage(res.ok ? "CV déposé et analysé." : errorText(await res.json()));
    e.target.value = "";
    setBusy(false);
    load();
  }

  async function post(path: string, okMessage: string) {
    setBusy(true);
    const res = await fetch(path, { method: "POST" });
    setMessage(res.ok ? okMessage : errorText(await res.json()));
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
    setMessage(res.ok ? "Profil enregistré." : errorText(await res.json()));
    load();
  }

  if (guest) {
    return (
      <p>
        <Link href="/login" className="underline underline-offset-4">Connectez-vous</Link> pour accéder à votre profil.
      </p>
    );
  }
  if (role && role !== "candidate") {
    return <p>Cette page est réservée aux candidats.</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Mon profil">
        Chaque dépôt crée une nouvelle version active. Les versions précédentes restent conservées.
      </PageHeader>

      <label className="block max-w-xl cursor-pointer rounded-md border border-dashed bg-card p-5">
        <span className="font-medium">Choisir un fichier PDF</span>
        <span className="block text-sm text-muted-foreground">
          Le PDF doit contenir du texte sélectionnable (pas un scan). 5 Mo maximum.
        </span>
        <input type="file" accept="application/pdf" onChange={upload} disabled={busy} className="mt-3 block text-sm" />
      </label>
      {message && <p role="status" className="text-sm">{message}</p>}

      {cvs.length === 0 && (
        <p className="text-muted-foreground">Aucun CV déposé pour le moment.</p>
      )}

      <div className="space-y-4">
        {cvs.map((cv) => (
          <Panel
            key={cv.id}
            title={`Version ${cv.version}${cv.is_active ? ", version active" : ""}`}
            action={
              <span className="text-sm text-muted-foreground">
                {new Date(cv.uploaded_at).toLocaleDateString("fr-FR")}
              </span>
            }
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="mr-2 text-sm font-medium"
                  style={{
                    color:
                      cv.extraction_status === "done"
                        ? "var(--ok)"
                        : cv.extraction_status === "failed"
                          ? "var(--bad)"
                          : "var(--warn)",
                  }}
                >
                  {STATUS_LABEL[cv.extraction_status]}
                </span>
                <a href={`/api/django/cv-versions/${cv.id}/download`}>
                  <Button variant="outline" size="sm">Télécharger</Button>
                </a>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => post(`/api/django/cv-versions/${cv.id}/reextract`, "Analyse relancée.")}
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
                <p role="alert" className="text-sm text-[var(--bad)]">{cv.extracted_data.error}</p>
              )}

              {cv.extraction_status === "done" && (
                <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
                  <Row label="Compétences">
                    {cv.extracted_data.skills?.map((s) => s.name).join(", ") || "Aucune"}
                  </Row>
                  <Row label="Expériences">
                    {cv.extracted_data.experiences
                      ?.map((e) => `${e.title}${e.duration ? ` (${e.duration})` : ""}`)
                      .join(" ; ") || "Aucune"}
                  </Row>
                  <Row label="Projets">
                    {cv.extracted_data.projects?.map((p) => p.name).join(" ; ") || "Aucun"}
                  </Row>
                  <Row label="Formation">
                    {cv.extracted_data.education?.map((e) => `${e.degree} ${e.years}`).join(" ; ") || "Aucune"}
                  </Row>
                  <Row label="Langues">
                    {cv.extracted_data.languages
                      ?.map((l) => `${l.name}${l.level ? ` (${l.level})` : ""}`)
                      .join(", ") || "Aucune"}
                  </Row>
                </dl>
              )}
              {!!cv.extracted_data.dropped && (
                <p className="text-xs text-muted-foreground">
                  {cv.extracted_data.dropped} élément(s) ignoré(s) faute de preuve dans le CV.
                </p>
              )}
            </div>
          </Panel>
        ))}
      </div>

      {profile && (
        <Panel title={`Mes informations, ${profile.full_name}`}>
          <div className="max-w-xl space-y-4">
            <label className="block text-sm font-medium">
              Compétences, séparées par des virgules
              <textarea
                className="mt-1 w-full border p-2 text-sm font-normal"
                rows={2}
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
              />
            </label>
            <label className="block text-sm font-medium">
              Formation
              <textarea
                className="mt-1 w-full border p-2 text-sm font-normal"
                rows={3}
                value={education}
                onChange={(e) => setEducation(e.target.value)}
              />
            </label>
            <Button onClick={saveProfile}>Enregistrer mon profil</Button>
          </div>
        </Panel>
      )}
    </div>
  );
}