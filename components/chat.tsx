"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CopilotKit } from "@copilotkit/react-core";
import { CopilotPopup } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";

export function Chat() {
  const pathname = usePathname();
  const [username, setUsername] = useState<string | null>(null);

  // Le chat n'existe que pour un utilisateur connecté, et seulement côté navigateur
  useEffect(() => {
    (async () => {
      const res = await fetch("/api/django/me");
      setUsername(res.ok ? (await res.json()).username : null);
    })();
  }, [pathname]);

  if (!username) return null;

  // key : un changement de compte repart sur une conversation neuve
  return (
    <CopilotKit key={username} runtimeUrl="/api/copilotkit">
      <CopilotPopup
        labels={{
          title: "Assistant RH",
          initial: "Bonjour. Posez votre question sur les offres, les candidatures ou les profils.",
          placeholder: "Écrivez votre question",
        }}
      />
    </CopilotKit>
  );
}