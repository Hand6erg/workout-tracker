export interface Config {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  corsOrigins: string[];
  /** Read-only key for GET /overview (#1089). Unset = the endpoint is off. */
  overviewToken: string | null;
  /** Whose training GET /overview summarises */
  overviewUserEmail: string | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  const jwtSecret = env.JWT_SECRET;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set');
  if (!jwtSecret || jwtSecret.length < 32) throw new Error('JWT_SECRET must be set and at least 32 characters');
  const overviewToken = env.OVERVIEW_TOKEN?.trim();
  if (overviewToken && overviewToken.length < 32) throw new Error('OVERVIEW_TOKEN must be at least 32 characters');
  return {
    port: Number(env.PORT ?? 8787),
    databaseUrl,
    jwtSecret,
    corsOrigins: (env.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:4173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    overviewToken: env.OVERVIEW_TOKEN?.trim() || null,
    overviewUserEmail: env.OVERVIEW_USER_EMAIL?.trim().toLowerCase() || null,
  };
}
