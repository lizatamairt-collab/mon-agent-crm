"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/kit";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleLogin() {
    setError("");
    setBusy(true);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (res.ok) {
      const me = await (await fetch("/api/django/me")).json();
      router.push(me.role === "candidate" ? "/profile" : "/offers");
    } else {
      setError("Nom d'utilisateur ou mot de passe incorrect.");
    }
    setBusy(false);
  }

  return (
    <div className="max-w-sm">
      <PageHeader title="Se connecter">Utilisez le compte fourni par votre entreprise ou celui que vous avez créé.</PageHeader>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          handleLogin();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="username">Nom d&apos;utilisateur</Label>
          <Input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Mot de passe</Label>
          <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-[var(--bad)]">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || !username || !password}>
          {busy ? "Connexion en cours..." : "Se connecter"}
        </Button>
      </form>

      <p className="mt-5 text-sm text-muted-foreground">
        Pas encore de compte ?{" "}
        <Link href="/register" className="underline underline-offset-4">Créer un compte candidat</Link>
      </p>

      <details className="mt-6 text-sm">
        <summary className="cursor-pointer font-medium">Comptes de démonstration</summary>
        <p className="mt-2 text-muted-foreground">
          Mot de passe : <code>Demo2026!Pass</code>. Candidate : <code>demo_sara</code>. Recruteur :{" "}
          <code>recruiter_demo</code>. Administrateur : <code>admin_demo</code>.
        </p>
      </details>
    </div>
  );
}