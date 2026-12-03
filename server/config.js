// Server configuration from environment variables.
const env = process.env;
const prod = env.NODE_ENV === 'production';

export const config = {
  prod,
  port: +(env.PORT || 8080),
  databaseUrl: env.DATABASE_URL || '',
  dbSsl: env.PGSSL === 'true',
  tokenPepper: env.TOKEN_PEPPER || (prod ? '' : 'dev-only-pepper-change-me'),
  allowedOrigins: (env.ALLOWED_ORIGINS || (prod ? '' : '*')).split(',').map((s) => s.trim()).filter(Boolean),
  turnSeconds: +(env.TURN_SECONDS || 20),
  botFillSeconds: +(env.BOT_FILL_SECONDS || 20),
  trustProxy: env.TRUST_PROXY !== 'false',
  animScale: +(env.ANIM_SCALE || 1), // tests only: speeds up server-side pacing
};

export function checkConfig() {
  const missing = [];
  if (!config.databaseUrl) missing.push('DATABASE_URL');
  if (!config.tokenPepper || config.tokenPepper.length < 24) missing.push('TOKEN_PEPPER (at least 24 characters)');
  if (prod && !config.allowedOrigins.length) missing.push('ALLOWED_ORIGINS');
  if (missing.length) {
    console.error('Missing required environment variables: ' + missing.join(', '));
    process.exit(1);
  }
}

export function originAllowed(origin) {
  if (!origin) return true; // native apps / curl
  if (config.allowedOrigins.includes('*')) return true;
  return config.allowedOrigins.some((o) => o === origin || (o.startsWith('*.') && origin.endsWith(o.slice(1))));
}
