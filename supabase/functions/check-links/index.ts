// Link Vault link status checker.
// Deploy with Supabase Edge Functions. Requires the standard SUPABASE_URL,
// SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY environment variables.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = request.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey || !authHeader?.startsWith("Bearer ")) {
    return Response.json({ error: "Missing configuration or authentication" }, { status: 401, headers: corsHeaders });
  }

  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });

  const serviceClient = createClient(url, serviceKey);
  const { data: admin, error: adminError } = await serviceClient
    .from("admin_users").select("user_id").eq("user_id", userData.user.id).maybeSingle();
  if (adminError || !admin) return Response.json({ error: "Forbidden" }, { status: 403, headers: corsHeaders });

  const { data: links, error: linksError } = await serviceClient.from("links").select("id,title,url");
  if (linksError) return Response.json({ error: "Could not load links" }, { status: 500, headers: corsHeaders });

  async function checkOne(link) {
    let status = "error";
    let statusCode = null;
    let errorMessage = null;
    const started = Date.now();
    try {
      const parsed = new URL(link.url);
      const host = parsed.hostname.toLowerCase();
      const isIpLiteral = /^\\d{1,3}(\\.\\d{1,3}){3}$/.test(host) || host.startsWith("[") || host.includes(":");
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password ||
          isIpLiteral || !host.includes(".") || host === "localhost" ||
          host.endsWith(".localhost") || host.endsWith(".local")) {
        throw new Error("Destination must be a public HTTP(S) domain");
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        let response = await fetch(parsed.href, { method: "HEAD", redirect: "manual", signal: controller.signal });
        if (response.status === 405 || response.status === 501) {
          await response.body?.cancel();
          response = await fetch(parsed.href, { method: "GET", headers: { Range: "bytes=0-0" }, redirect: "manual", signal: controller.signal });
          await response.body?.cancel();
        }
        statusCode = response.status;
        status = response.status >= 200 && response.status < 300 ? "online" :
          response.status >= 300 && response.status < 400 ? "redirect" : "unavailable";
      } finally {
        clearTimeout(timeout);
      }
    } catch (error) {
      errorMessage = error instanceof Error ? error.message.slice(0, 240) : "Request failed";
      status = "error";
    }
    return { link_id: link.id, status, status_code: statusCode, response_ms: Date.now() - started, checked_at: new Date().toISOString(), error_message: errorMessage };
  }

  const results = [];
  const allLinks = links || [];
  for (let i = 0; i < allLinks.length; i += 6) {
    const batch = await Promise.all(allLinks.slice(i, i + 6).map(checkOne));
    results.push(...batch);
  }

  if (results.length) {
    const { error } = await serviceClient.from("link_checks").upsert(results, { onConflict: "link_id" });
    if (error) return Response.json({ error: "Could not save link checks" }, { status: 500, headers: corsHeaders });
  }
  return Response.json({ checked: results.length, results }, { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
