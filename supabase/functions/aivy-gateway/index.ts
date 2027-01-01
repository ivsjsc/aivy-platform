import postgres from "npm:postgres@3.4.12";
import { handleHttp, createInjectionAdapter } from "./transport.mjs";

type ApiApp = { inject: (request: Record<string, unknown>) => Promise<any> };
let appPromise: Promise<ApiApp> | undefined;
let stage = 'initial';

async function start(): Promise<ApiApp> {
  stage = 'config';
  const adminUrl = Deno.env.get("SUPABASE_DB_URL");
  if (!adminUrl && !Deno.env.get("AIVY_DATABASE_URL")) throw new Error("Missing database configuration");
  let runtimeUrl = Deno.env.get("AIVY_DATABASE_URL");
  let sessionSecret = Deno.env.get("AIVY_SESSION_SECRET");
  // Supabase injects its administrative URL into all functions. Use it only
  // to retrieve Aivy-specific Vault secrets; the API uses a restricted login.
  if (!runtimeUrl || !sessionSecret) {
    if (!adminUrl) throw new Error("Missing Vault bootstrap configuration");
    stage = 'vault-connect';
    const bootstrap = postgres(adminUrl, { max: 1, prepare: false, ssl: "require", connect_timeout: 10 });
    try {
      stage = 'vault-read';
      const rows = await bootstrap<{ name: string; decrypted_secret: string }[]>`
        select name, decrypted_secret from vault.decrypted_secrets
        where name in ('aivy_edge_database_password_v1', 'aivy_edge_session_secret_v1')
      `;
      const values = new Map(rows.map(row => [row.name, row.decrypted_secret]));
      if (!runtimeUrl) {
        const password = values.get("aivy_edge_database_password_v1");
        if (!password) throw new Error("Missing Aivy runtime credential");
        const url = new URL(adminUrl);
        const username = decodeURIComponent(url.username);
        // Support direct PostgreSQL and the project-suffixed Supavisor username.
        url.username = username.startsWith("postgres.") ? username.replace(/^postgres\./, "aivy_edge_runtime.") : "aivy_edge_runtime";
        url.password = password;
        runtimeUrl = url.toString();
      }
      sessionSecret ??= values.get("aivy_edge_session_secret_v1");
    } finally {
      await bootstrap.end({ timeout: 3 });
    }
  }
  stage = 'vault-validate';
  if (!runtimeUrl || !sessionSecret || sessionSecret.length < 32) throw new Error("Incomplete runtime configuration");
  // runtime identity is never allowed to be the administrative connection.
  stage = 'runtime-role';
  const check = postgres(runtimeUrl, { max: 1, prepare: false, ssl: "require", connect_timeout: 10 });
  try {
    const [identity] = await check<{ current_user: string; bypass: boolean }[]>`
      select current_user, rolbypassrls as bypass from pg_roles where rolname=current_user
    `;
    if (!identity || identity.bypass || !["aivy_edge_runtime", "aivy_app"].includes(identity.current_user)) {
      throw new Error("Invalid Aivy database identity");
    }
  } finally { await check.end({ timeout: 3 }); }
  stage = 'api-import';
  const { createApp } = await import("./app.generated.mjs");
  stage = 'api-ready';
  const app = await createApp({
    DATABASE_URL: runtimeUrl, AIVY_SESSION_SECRET: sessionSecret,
    NODE_ENV: "production", AIVY_SKIP_BOOTSTRAP: "true",
    AIVY_DB_POOL_SIZE: "1", AIVY_DB_PREPARE: "false",
  });
  const adapter = createInjectionAdapter(app);
  await app.ready();
  return adapter;
}

Deno.serve(async request => {
  try {
    appPromise ??= start().catch(error => { appPromise = undefined; throw error; });
    return await handleHttp(request, await appPromise);
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error && typeof error.code === 'string' && /^[A-Z0-9_]{1,40}$/.test(error.code) ? error.code : 'UNKNOWN';
    console.error('aivy startup failure', stage, code, error instanceof Error ? error.name : 'Error');
    // Never expose connection strings, Vault values, or provider secrets.
    return Response.json({ error: "Aivy backend chưa sẵn sàng", code: "AIVY_NOT_READY" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
});
