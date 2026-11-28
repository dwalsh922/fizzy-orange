import type { Env } from "./env";

// Cloudflare Turnstile, the "are you a person" check on the mailing-list sign-up. It stops scripts typing
// strangers' addresses into the form (subscription bombing: Sleepover Club's copy of this list was hit in
// Nov 2026), which spends Bouncer credits and sends the welcome email to people who never asked.
// Off until TURNSTILE_SECRET_KEY is set; the widget's public site key lives in assets/signup.js.
export const turnstileOn = (env: Env) => Boolean(env.TURNSTILE_SECRET_KEY);

/** True when the token from the page is a fresh pass from Cloudflare. Unreachable or unsure counts as a fail. */
export async function humanCheck(env: Env, token: string, ip: string | null): Promise<boolean> {
  if (!turnstileOn(env)) return true;
  if (!token || token.length > 2048) return false;
  const body = new FormData();
  body.set("secret", env.TURNSTILE_SECRET_KEY!);
  body.set("response", token);
  if (ip) body.set("remoteip", ip);
  try {
    const r = await fetch(env.TURNSTILE_API_BASE ?? "https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const j = (await r.json()) as { success?: boolean; action?: string };
    return j.success === true && (!j.action || j.action === "signup");
  } catch {
    return false;
  }
}
