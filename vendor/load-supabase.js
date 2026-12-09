(() => {
  const ready = (async () => {
    if (typeof DecompressionStream !== "function") {
      throw new Error("This browser doesn't support local SDK decompression.");
    }
    const partPaths = Array.from({ length: 15 }, (_, index) =>
      "../vendor/supabase.bundle.part" + String(index + 1).padStart(2, "0") + ".b64?v=2.120.0"
    );
    const parts = await Promise.all(partPaths.map(async path => {
      const response = await fetch(path, { cache: "force-cache" });
      if (!response.ok) throw new Error("Local Supabase bundle segment failed (" + response.status + ").");
      return (await response.text()).trim();
    }));
    const binary = atob(parts.join(""));
    const compressed = Uint8Array.from(binary, character => character.charCodeAt(0));
    const decompressed = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
    const source = await new Response(decompressed).text();
    await new Promise((resolve, reject) => {
      const blobUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      const script = document.createElement("script");
      script.src = blobUrl;
      script.onload = () => { URL.revokeObjectURL(blobUrl); resolve(); };
      script.onerror = () => { URL.revokeObjectURL(blobUrl); reject(new Error("Local Supabase SDK script failed to execute.")); };
      document.head.append(script);
    });
    if (typeof window.supabase?.createClient !== "function") {
      throw new Error("Local Supabase SDK loaded without createClient.");
    }
  })();
  window.__supabaseReady = ready;
})();
