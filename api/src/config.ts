/** All secrets come from environment variables; nothing is hardcoded. */
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

export const config = {
  get mongoUri() { return required('MONGODB_URI'); },
  get jwtSecret() {
    const s = required('JWT_SECRET');
    if (s.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
    return s;
  },
  port: Number(process.env.PORT ?? 4000),
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  isProd: process.env.NODE_ENV === 'production',
  get brevoKey() { return process.env.BREVO_API_KEY ?? ''; },
  get mailFrom() { return process.env.MAIL_FROM ?? ''; },
};
