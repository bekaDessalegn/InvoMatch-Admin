import { useSyncExternalStore } from "react";

/** Pages live after the #, so refresh, back and shared links open the same page. */
const read = () => window.location.hash.replace(/^#\/?/, "");
const subscribe = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

export function useRoute(): { parts: string[]; params: URLSearchParams } {
  const hash = useSyncExternalStore(subscribe, read);
  const [path = "", search = ""] = hash.split("?");
  return { parts: path.split("/").filter(Boolean), params: new URLSearchParams(search) };
}

export function go(path: string, replace = false) {
  if (replace) {
    window.history.replaceState(null, "", `#/${path}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else window.location.hash = `/${path}`;
}

/** Changes filters in the address without adding a step to the back button. */
export function setParams(path: string, params: URLSearchParams, changes: Record<string, string | null>) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  const text = next.toString();
  go(text ? `${path}?${text}` : path, true);
}
