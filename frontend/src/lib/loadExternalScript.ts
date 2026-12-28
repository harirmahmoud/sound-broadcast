const scriptPromises = new Map<string, Promise<void>>();

/**
 * Dynamically load an external script once and reuse its promise across adapters.
 */
export function loadExternalScript(src: string): Promise<void> {
  const existing = scriptPromises.get(src);
  if (existing) {
    return existing;
  }

  const promise = new Promise<void>((resolve, reject) => {
    const alreadyPresent = document.querySelector<HTMLScriptElement>(
      `script[src="${src}"]`
    );
    if (alreadyPresent && alreadyPresent.dataset.loaded === 'true') {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      scriptPromises.delete(src);
      reject(new Error(`Failed to load external script: ${src}`));
    };
    document.head.appendChild(script);
  });

  scriptPromises.set(src, promise);
  return promise;
}
