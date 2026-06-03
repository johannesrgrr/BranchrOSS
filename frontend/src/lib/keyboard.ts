import type { KeyboardEvent } from "react";

export function shouldSubmitPrompt(event: KeyboardEvent<HTMLTextAreaElement>) {
  return event.key === "Enter" && !event.shiftKey && !event.metaKey && !event.ctrlKey;
}
