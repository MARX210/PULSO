// Guarda o token de sessão e anexa ele em toda chamada para /api.
const TOKEN_KEY = "pulso_token";

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setToken(token: string) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* sem storage */
  }
}

export const UNAUTHORIZED_EVENT = "pulso:unauthorized";

/** Intercepta fetch: adiciona Authorization nas rotas protegidas e avisa quando a sessão cai. */
export function installAuthFetch() {
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
    const path = url.startsWith("http") ? new URL(url).pathname : url;
    const isApi = path.startsWith("/api/");
    const isPublic = path.startsWith("/api/auth/");

    if (isApi && !isPublic) {
      const token = getToken();
      const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      if (token) headers.set("Authorization", `Bearer ${token}`);
      init = { ...init, headers };
    }

    const res = await original(input, init);
    if (isApi && !isPublic && res.status === 401) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    return res;
  };
}
