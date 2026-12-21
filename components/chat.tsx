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
          title: "Assistant IA",
          initial: "Bonjour ! Comment puis-je vous aider ?",
        }}
      />
    </CopilotKit>
  );
}