import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const RECOVERY_PEPPER = Deno.env.get("ACCOUNT_RECOVERY_PEPPER")!;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const authClient = createClient(SUPABASE_URL, ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const allowedOrigin = (origin: string | null) => {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    const allowedHost =
      url.hostname === "ryaznotonline.github.io" ||
      (url.hostname.endsWith(".vercel.app") && url.hostname.startsWith("link-vault2-")) ||
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1";
    return allowedHost && (url.protocol === "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1")
      ? origin
      : null;
  } catch {
    return null;
  }
};

function response(body: Record<string, unknown>, status = 200, origin: string | null = null) {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, x-client-info, apikey, content-type");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function normalizeUsername(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const username = value.trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return null;
  return username.toLowerCase();
}

function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 10 && value.length <= 128;
}

function makeRecoveryCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const chars = Array.from(bytes, byte => alphabet[byte % alphabet.length]);
  return [chars.slice(0,4), chars.slice(4,8), chars.slice(8,12), chars.slice(12,16)]
    .map(group => group.join("")).join("-");
}

async function hashRecoveryCode(username: string, code: string): Promise<string> {
  // The server-only service-role secret acts as a pepper; only the digest is stored.
  const input = new TextEncoder().encode(`${username}:${code.replaceAll("-", "").toUpperCase()}:${RECOVERY_PEPPER}`);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

const authEmail = (username: string) => `${username}@accounts.linkvault.invalid`;

Deno.serve(async request => {
  const origin = allowedOrigin(request.headers.get("origin"));
  if (request.method === "OPTIONS") {
    if (!origin) return new Response("Forbidden", { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
      },
    });
  }
  if (request.method !== "POST" || !origin) {
    return response({ error: "Request not allowed." }, 403);
  }

  try {
    const body = await request.json();
    const action = body?.action;
    const username = normalizeUsername(body?.username);
    if (!username) return response({ error: "Choose a username with 3–20 letters, numbers, or underscores." }, 400, origin);

    if (action === "register") {
      if (!validPassword(body?.password)) {
        return response({ error: "Password must be between 10 and 128 characters." }, 400, origin);
      }
      const contactEmail = typeof body?.email === "string" && body.email.trim() ? body.email.trim().toLowerCase() : null;
      if (contactEmail && (contactEmail.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(contactEmail))) {
        return response({ error: "Enter a valid email address, or leave it blank." }, 400, origin);
      }
      const recoveryCode = makeRecoveryCode();
      const recoveryHash = await hashRecoveryCode(username, recoveryCode);
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: authEmail(username),
        password: body.password,
        email_confirm: true,
        user_metadata: { username },
      });
      if (createError || !created.user) {
        return response({ error: "That username is unavailable, or the account couldn't be created. Try another username." }, 409, origin);
      }

      const { error: profileError } = await admin.from("profiles").insert({
        id: created.user.id,
        username: body.username.trim(),
        username_normalized: username,
        contact_email: contactEmail,
        recovery_code_hash: recoveryHash,
      });
      if (profileError) {
        await admin.auth.admin.deleteUser(created.user.id);
        const conflict = profileError.code === "23505";
        return response({
          error: conflict ? "That username is already taken. Try another one." : "Your account couldn't be finished. Please try again.",
        }, conflict ? 409 : 500, origin);
      }

      const { data: signedIn, error: signInError } = await authClient.auth.signInWithPassword({
        email: authEmail(username),
        password: body.password,
      });
      if (signInError || !signedIn.session) {
        await admin.from("profiles").delete().eq("id", created.user.id);
        await admin.auth.admin.deleteUser(created.user.id);
        return response({ error: "Your account was created but sign-in couldn't be started. Please try again." }, 500, origin);
      }

      return response({
        session: signedIn.session,
        username: body.username.trim(),
        recovery_code: recoveryCode,
      }, 201, origin);
    }

    if (action === "sign_in") {
      if (!validPassword(body?.password)) {
        return response({ error: "Check your username and password." }, 401, origin);
      }
      const { data: profile, error: profileError } = await admin
        .from("profiles")
        .select("id")
        .eq("username_normalized", username)
        .maybeSingle();
      if (profileError || !profile) return response({ error: "Check your username and password." }, 401, origin);

      const { data, error } = await authClient.auth.signInWithPassword({
        email: authEmail(username),
        password: body.password,
      });
      if (error || !data.session) return response({ error: "Check your username and password." }, 401, origin);
      return response({ session: data.session, username: username }, 200, origin);
    }

    if (action === "recover") {
      if (!validPassword(body?.new_password) || typeof body?.recovery_code !== "string") {
        return response({ error: "Enter a valid recovery code and a new password of at least 10 characters." }, 400, origin);
      }
      const { data: profile, error: profileError } = await admin
        .from("profiles")
        .select("id,recovery_code_hash")
        .eq("username_normalized", username)
        .maybeSingle();
      if (profileError || !profile) return response({ error: "Username or recovery code is incorrect." }, 401, origin);

      const suppliedHash = await hashRecoveryCode(username, body.recovery_code);
      if (suppliedHash !== profile.recovery_code_hash) {
        return response({ error: "Username or recovery code is incorrect." }, 401, origin);
      }

      const { error: passwordError } = await admin.auth.admin.updateUserById(profile.id, {
        password: body.new_password,
      });
      if (passwordError) return response({ error: "Password couldn't be changed. Try again." }, 500, origin);

      const nextCode = makeRecoveryCode();
      const nextHash = await hashRecoveryCode(username, nextCode);
      const { data: rotated, error: rotateError } = await admin.from("profiles").update({
        recovery_code_hash: nextHash,
        recovery_code_rotated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", profile.id).eq("recovery_code_hash", profile.recovery_code_hash).select("id").maybeSingle();
      if (rotateError || !rotated) {
        return response({
          error: "Your password was changed, but recovery-code rotation needs support. Contact the site owner before signing out.",
        }, 500, origin);
      }

      return response({ message: "Password updated.", recovery_code: nextCode }, 200, origin);
    }

    return response({ error: "Unknown account action." }, 400, origin);
  } catch {
    return response({ error: "Something went wrong. Please try again." }, 500, origin);
  }
});
