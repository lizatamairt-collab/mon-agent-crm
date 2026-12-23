"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { APPLICATION_STATUS, PageHeader, errorText } from "@/components/kit";

type Offer = {
  id: number;
  title: string;
  description: string;
  required_skills: string[];
  nice_to_have_skills: string[];
  min_experience_months: number;
  language_required: string;
  status: string;
};
type Application = { id: number; offer: number; status: string };

export default function OffersPage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [role, setRole] = useState("");
  const [guest, setGuest] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    const me = await fetch("/api/django/me");
    if (me.status === 401) return setGuest(true);
    const { role } = await me.json();
    setRole(role);
    const res = await fetch("/api/django/offers");
    if (res.ok) setOffers(await res.json());
    if (role === "candidate") {
      const apps = await fetch("/api/django/applications");
      if (apps.ok) setApplications(await apps.json());
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function apply(offerId: number) {
    const res = await fetch("/api/django/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offer: offerId }),
    });
    setMessage(res.ok ? "Candidature envoyée." : errorText(await res.json()));
    load();
  }

  if (guest) {
    return (
      <div>
        <PageHeader title="Offres d'emploi" />
        <p>
          <Link href="/login" className="underline underline-offset-4">Connectez-vous</Link> pour consulter les offres.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Offres d'emploi">
        {role === "candidate"
          ? "Postulez en un clic : votre CV actif est joint à la candidature."
          : "Les compétences obligatoires servent de base au classement des candidats."}
      </PageHeader>
      {message && <p role="status" className="mb-4 text-sm">{message}</p>}

      {offers.length === 0 && (
        <p className="text-muted-foreground">Aucune offre n&apos;est publiée pour le moment.</p>
      )}

      <ul className="divide-y border-y">
        {offers.map((o) => {
          const application = applications.find((a) => a.offer === o.id);
          return (
            <li key={o.id} className="grid gap-4 py-6 md:grid-cols-[1fr_12rem]">
              <div className="max-w-2xl">
                <h2 className="text-lg font-semibold">{o.title}</h2>
                <p className="mt-1 text-muted-foreground">{o.description}</p>
                <dl className="mt-3 grid grid-cols-[7rem_1fr] gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Obligatoire</dt>
                  <dd>{o.required_skills.join(", ") || "Non précisé"}</dd>
                  <dt className="text-muted-foreground">Souhaité</dt>
                  <dd>{o.nice_to_have_skills.join(", ") || "Non précisé"}</dd>
                  {o.min_experience_months > 0 && (
                    <>
                      <dt className="text-muted-foreground">Expérience</dt>
                      <dd>{o.min_experience_months} mois minimum</dd>
                    </>
                  )}
                  {o.language_required && (
                    <>
                      <dt className="text-muted-foreground">Langue</dt>
                      <dd>{o.language_required}</dd>
                    </>
                  )}
                </dl>
              </div>

              <div className="text-sm md:text-right">
                {role === "candidate" ? (
                  application ? (
                    <p>
                      <span className="text-muted-foreground">Votre candidature : </span>
                      <span className="font-medium">{APPLICATION_STATUS[application.status] ?? application.status}</span>
                    </p>
                  ) : (
                    <Button onClick={() => apply(o.id)}>Postuler</Button>
                  )
                ) : (
                  <p className="text-muted-foreground">{o.status === "open" ? "Offre ouverte" : "Offre fermée"}</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}