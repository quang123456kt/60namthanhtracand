// Hosting this exhibition on the stable domain does not enable real case intake.
// The public demo and private Preview use distinct keys and separate archives.
export function isPublicExhibit() {
  return process.env.VERCEL_ENV === 'production' &&
    /^[a-f0-9]{64}$/i.test(process.env.TT_PUBLIC_DEMO_KEY || '') &&
    (process.env.APP_ENV || 'STAGING') === 'STAGING' &&
    !process.env.TT_DEMO_KEY && !process.env.INITIAL_ADMIN_PASSWORD &&
    !process.env.ADMIN_BOOTSTRAP_PASSCODE;
}

export function isContestDemo() {
  return isPublicExhibit() || Boolean(process.env.VERCEL_ENV === 'preview' && process.env.TT_DEMO_KEY);
}
