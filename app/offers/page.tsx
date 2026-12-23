"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Offer = { id: number; title: string; description: string; required_skills: string[] };

export default function OffersPage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [role, setRole] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    (async () => {
      const me = await fetch("/api/django/me");
      if (me.status === 401) return setMessage("Non connecté : va sur /login");
      setRole((await me.json()).role);
      setOffers(await (await fetch("/api/django/offers")).json());
    })();
  }, []);

  async function apply(offerId: number) {
    const res = await fetch("/api/django/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offer: offerId }),
    });
    setMessage(res.ok ? "Candidature envoyée" : JSON.stringify(await res.json()));
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Offres d&apos;emploi</h2>
      {message && <p>{message}</p>}
      {offers.map((o) => (
        <div key={o.id} className="rounded-lg border p-4">
          <h3 className="font-semibold">{o.title}</h3>
          <p className="text-sm">{o.description}</p>
          <p className="text-sm">Compétences : {o.required_skills.join(", ")}</p>
          {role === "candidate" && (
            <Button className="mt-2" onClick={() => apply(o.id)}>Postuler</Button>
          )}
        </div>
      ))}
    </div>
  );
}