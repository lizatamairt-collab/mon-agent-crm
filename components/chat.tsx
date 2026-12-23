"use client";

import { CopilotKit } from "@copilotkit/react-core";
import { CopilotPopup } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";

export function Chat({ children }: { children: React.ReactNode }) {
  return (
    <CopilotKit runtimeUrl="/api/copilotkit">
      {children}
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