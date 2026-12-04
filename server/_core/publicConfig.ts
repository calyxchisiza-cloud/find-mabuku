// Only these public values may reach the browser. Never serialize process.env.
// The Supabase anon key is public by design (it is shipped in every Supabase
// web client); RLS and our API remain the enforcement points.
export function publicPlatformConfig(env: NodeJS.ProcessEnv = process.env) {
  return {
    supabaseUrl: env.SUPABASE_URL ?? "",
    supabaseAnonKey: env.SUPABASE_ANON_KEY ?? "",
    aiEnabled: Boolean((env.GEMINI_API_KEY ?? "").trim()),
  };
}

export function publicPlatformScript(env: NodeJS.ProcessEnv = process.env): string {
  const json = JSON.stringify(publicPlatformConfig(env)).replaceAll("<", "\\u003c");
  return `window.__PLATFORM_CONFIG__=${json};`;
}
