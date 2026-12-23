"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Evidence, MarkLegend, StatusMark } from "@/components/kit";

const START: Record<string, { href: string; label: string; text: string }> = {
  candidate: {
    href: "/profile",
    label: "Déposer mon CV",
    text: "Déposez votre CV, vérifiez les informations extraites et suivez vos candidatures.",
  },
  recruiter: {
    href: "/ranking",
    label: "Voir le classement",
    text: "Classez les candidats par offre, ouvrez les preuves et préparez les entretiens.",
  },
  admin: {
    href: "/administration",
    label: "Ouvrir l'administration",
    text: "Gérez les comptes, la grille de score et le journal des actions.",
  },
};

export default function HomePage() {
  const [role, setRole] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/django/me");
      setRole(res.ok ? (await res.json()).role : null);
      setReady(true);
    })();
  }, []);

  const start = role ? START[role] : undefined;

  return (
    <div className="space-y-12">
      <section className="max-w-2xl space-y-5">
        <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight">
          Chaque score garde sa preuve.
        </h1>
        <p className="text-lg text-muted-foreground">
          Déposez un CV, comparez-le aux offres, puis vérifiez dans le texte même du CV pourquoi
          un candidat est classé à cette place.
        </p>
        {ready && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {start ? (
              <>
                <Link href={start.href}><Button>{start.label}</Button></Link>
                <span className="text-sm text-muted-foreground">{start.text}</span>
              </>
            ) : (
              <>
                <Link href="/login"><Button>Se connecter</Button></Link>
                <Link href="/register"><Button variant="outline">Créer un compte candidat</Button></Link>
              </>
            )}
          </div>
        )}
      </section>

      <section aria-label="Exemple d'analyse" className="grid gap-8 md:grid-cols-[1.25fr_1fr]">
        <div className="rounded-md border bg-white p-7">
          <p className="mb-4 text-sm text-muted-foreground">Extrait d&apos;un CV (exemple)</p>
          <p className="max-w-prose font-[family-name:var(--font-quote)] text-xl leading-9">
            Étudiante en informatique. Stage de six mois en développement web avec Python,{" "}
            <Evidence quoted={false}>Django</Evidence> et <Evidence quoted={false}>PostgreSQL</Evidence>.
            Réalisation d&apos;une API REST.{" "}
            <Evidence quoted={false}>Anglais : niveau intermédiaire.</Evidence>
          </p>
        </div>

        <div className="space-y-4">
          <h2 className="font-semibold">Ce que le classement en retient</h2>
          <ul className="space-y-3">
            <li className="flex gap-3">
              <StatusMark status="present" />
              <span>Django : preuve concrète, un stage de six mois.</span>
            </li>
            <li className="flex gap-3">
              <StatusMark status="present" />
              <span>PostgreSQL : preuve concrète dans le même stage.</span>
            </li>
            <li className="flex gap-3">
              <StatusMark status="partial" />
              <span>Anglais : preuve partielle, le niveau est intermédiaire.</span>
            </li>
          </ul>
          <MarkLegend />
          <p className="text-sm text-muted-foreground">
            Le score aide à décider. La décision finale reste au recruteur.
          </p>
        </div>
      </section>
    </div>
  );
}