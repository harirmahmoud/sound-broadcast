export function getHttpBaseUrl(): string {
  const configured = import.meta.env.VITE_BACKEND_URL as string | undefined;
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return window.location.origin;
}

export function getWsBaseUrl(): string {
  const httpBase = getHttpBaseUrl();
  return httpBase.replace(/^http/i, 'ws');
}
