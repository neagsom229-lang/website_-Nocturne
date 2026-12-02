// backend/lib/authLimiter.js
import rateLimit from 'express-rate-limit';

// The sign-in budget covers credential submissions and other state-changing
// auth calls (POSTs: signin, signup, reset, change-password, ...).
//
// Safe GETs under /api/auth are NOT sign-in attempts:
//   - GET /me             — session probe fired on every page load
//   - GET /signin/google  — OAuth redirect start (navigation, no credentials)
//   - GET /sessions, GET /activity, GET /signin/facebook — reads
// Charging them to the 20-per-15-minutes credential budget made ordinary
// page loads (x React StrictMode double-mount in dev) return 429 and block
// sign-in entirely. Per-route limiters (signin: 5/min, signup: 3/min, ...)
// still guard the credential endpoints themselves.
export function createAuthLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (request) => request.method === 'GET',
    message: { error: 'Too many sign-in attempts. Take a breath and try again in a little while.' },
  });
}
