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

  const results = [];
  for (const link of links || []) {
    let status = "error";
    let statusCode = null;
    let responseMs = null;
    let errorMessage = null;
    const started = Date.now();
    try {
      const parsed = new URL(link.url);
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password ||
          parsed.hostname === "localhost" || parsed.hostname.endsWith(".localhost") ||
          parsed.hostname.endsWith(".local") || parsed.hostname === "127.0.0.1" ||
          parsed.hostname === "::1" || parsed.hostname.startsWith("10.") ||
          parsed.hostname.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[01])\./.test(parsed.hostname)) {
        throw new Error("Destination is not an allowed public HTTP(S) URL");
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(parsed.href, { method: "HEAD", redirect: "manual", signal: controller.signal });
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
    responseMs = Date.now() - started;
    results.push({ link_id: link.id, status, status_code: statusCode, response_ms: responseMs, checked_at: new Date().toISOString(), error_message: errorMessage });
  }

  if (results.length) {
    const { error } = await serviceClient.from("link_checks").upsert(results, { onConflict: "link_id" });
    if (error) return Response.json({ error: "Could not save link checks" }, { status: 500, headers: corsHeaders });
  }
  return Response.json({ checked: results.length, results }, { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
