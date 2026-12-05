const TOKEN_KEY = "eventiq_access_token";
const CHAT_DRAFT_KEY = "eventiq_chat_draft";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore
  }
}

export function getChatDraft(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(CHAT_DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setChatDraft(draft: string): void {
  if (typeof window === "undefined") return;
  try {
    if (draft) {
      window.sessionStorage.setItem(CHAT_DRAFT_KEY, draft);
    } else {
      window.sessionStorage.removeItem(CHAT_DRAFT_KEY);
    }
  } catch {
    // Ignore
  }
}
