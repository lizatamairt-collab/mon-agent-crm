"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CopilotKit } from "@copilotkit/react-core";
import { CopilotPopup } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";

export function Chat() {
  const pathname = usePathname();
  const [username, setUsername] = useState<string | null>(null);
  const [name, setName] = useState("Ava");
  const [language, setLanguage] = useState("fr");

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/django/assistant-settings");
    if (res.ok) {
      const data = await res.json();
      setName(data.name);
      setLanguage(data.language);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/django/me");
      const user = res.ok ? (await res.json()).username : null;
      setUsername(user);
      if (user) loadSettings();
    })();
  }, [pathname, loadSettings]);

  // La page d'accueil prévient le chat dès que les réglages sont enregistrés
  useEffect(() => {
    window.addEventListener("assistant-settings-changed", loadSettings);
    return () => window.removeEventListener("assistant-settings-changed", loadSettings);
  }, [loadSettings]);

  if (!username) return null;

  const en = language === "en";
  // key : un changement de compte repart sur une conversation neuve
  return (
    <CopilotKit key={username} runtimeUrl="/api/copilotkit">
      <CopilotPopup
        labels={{
          title: en ? `${name}, HR assistant` : `${name}, assistant RH`,
          initial: en
            ? `Hello! I'm ${name}. Ask me about offers, applications or profiles.`
            : `Bonjour ! Je suis ${name}. Posez votre question sur les offres, les candidatures ou les profils.`,
          placeholder: en ? "Type your question" : "Écrivez votre question",
        }}
      />
    </CopilotKit>
  );
}