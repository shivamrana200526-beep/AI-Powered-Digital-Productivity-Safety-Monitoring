import express from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import config from '@aipd/config';
import { registerSchema, loginSchema, verifyPinSchema, setPinSchema } from '@aipd/validation';
import { UserRole } from '@aipd/shared-types';
import { registerUser, loginUser, upsertGoogleUser } from './authService.js';
import { authenticate, requireRole } from './authMiddleware.js';
import { getParentPinStatus, verifyParentPin, setParentPin } from './pinService.js';

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const validated = registerSchema.parse(req.body);
    const result = await registerUser(validated);
    res.status(201).json(result);
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ error: 'Validation failed', details: err.errors });
    }
    const status = err.statusCode || 500;
    res.status(status).json({ error: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const validated = loginSchema.parse(req.body);
    const result = await loginUser(validated);
    res.json(result);
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ error: 'Validation failed', details: err.errors });
    }
    const status = err.statusCode || 500;
    res.status(status).json({ error: err.message });
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

function resolveGoogleRedirectUri(req) {
  if (config.googleRedirectUri) return config.googleRedirectUri;
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host');
  return `${proto}://${host}/api/auth/google/callback`;
}

/**
 * GET /api/auth/google/status - Check whether Google OAuth is configured
 */
router.get('/google/status', (req, res) => {
  res.json({
    enabled: Boolean(config.googleClientId && config.googleClientSecret),
  });
});

/**
 * GET /api/auth/google - Start Google OAuth 2.0 Authorization Code flow
 */
router.get('/google', (req, res) => {
  const role = req.query.role === 'PARENT' ? 'PARENT' : 'STUDENT';
  const targetPath = role === 'PARENT' ? '/parent/' : '/student/';

  if (!config.googleClientId || !config.googleClientSecret) {
    const msg = encodeURIComponent('Google OAuth is not configured on this server yet (missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).');
    return res.redirect(`${targetPath}?oauth_error=${msg}`);
  }

  const state = jwt.sign(
    { role, targetPath, nonce: crypto.randomBytes(12).toString('hex') },
    config.jwtSecret,
    { expiresIn: '10m' }
  );

  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: resolveGoogleRedirectUri(req),
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state,
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

/**
 * GET /api/auth/google/callback - Exchange code, store user in DB, issue app JWT
 */
router.get('/google/callback', async (req, res) => {
  let targetPath = '/student/';
  let role = 'STUDENT';

  try {
    const { code, state, error } = req.query;
    if (state) {
      const decodedState = jwt.verify(String(state), config.jwtSecret);
      role = decodedState.role === 'PARENT' ? 'PARENT' : 'STUDENT';
      targetPath = decodedState.targetPath === '/parent/' ? '/parent/' : '/student/';
    } else {
      throw new Error('Missing OAuth state parameter.');
    }

    if (error) {
      throw new Error(`Google sign-in cancelled or denied (${error}).`);
    }
    if (!code) {
      throw new Error('Missing Google authorization code.');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: config.googleClientId,
        client_secret: config.googleClientSecret,
        redirect_uri: resolveGoogleRedirectUri(req),
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Failed to exchange Google authorization code.');
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json();
    if (!profileRes.ok || !profile.sub || !profile.email) {
      throw new Error('Failed to fetch Google user profile.');
    }

    const { token } = await upsertGoogleUser({
      googleId: profile.sub,
      email: profile.email,
      name: profile.name || profile.given_name || profile.email.split('@')[0],
      avatarUrl: profile.picture || null,
      role,
    });

    res.redirect(`${targetPath}?oauth_token=${encodeURIComponent(token)}`);
  } catch (err) {
    const msg = encodeURIComponent(err.message || 'Google sign-in failed.');
    res.redirect(`${targetPath}?oauth_error=${msg}`);
  }
});

/**
 * GET /api/auth/pin/status - Check PIN configuration & lockout state
 */
router.get('/pin/status', authenticate, requireRole(UserRole.PARENT), async (req, res) => {
  try {
    const status = await getParentPinStatus(req.user.id);
    res.json(status);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

/**
 * POST /api/auth/pin/verify - Verify PIN to authorize sensitive action or unlock session
 */
router.post('/pin/verify', authenticate, requireRole(UserRole.PARENT), async (req, res) => {
  try {
    const validated = verifyPinSchema.parse(req.body);
    const result = await verifyParentPin(req.user.id, validated.pin, req);
    res.json(result);
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ error: 'Validation failed', details: err.errors });
    }
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

/**
 * POST /api/auth/pin/set - Create or update 4-6 digit parent PIN
 */
router.post('/pin/set', authenticate, requireRole(UserRole.PARENT), async (req, res) => {
  try {
    const validated = setPinSchema.parse(req.body);
    const result = await setParentPin(req.user.id, validated.pin, validated.currentPin, req);
    res.json(result);
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ error: 'Validation failed', details: err.errors });
    }
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

export default router;
