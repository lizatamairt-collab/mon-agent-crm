"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export default function CounterPage() {
  const [value, setValue] = useState(0);

  // Au chargement : récupérer la valeur actuelle
  useEffect(() => {
    fetch("/api/counter")
      .then((res) => res.json())
      .then((data) => setValue(data.value));
  }, []);

  async function update(action: "increment" | "decrement") {
    const res = await fetch("/api/counter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    setValue(data.value); // useState met à jour l'affichage sans recharger
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Compteur : {value}</h2>
      <div className="flex gap-2">
        <Button onClick={() => update("decrement")}>- Décrémenter</Button>
        <Button onClick={() => update("increment")}>+ Incrémenter</Button>
      </div>
    </div>
  );
}