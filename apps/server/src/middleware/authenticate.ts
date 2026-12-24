import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import config from '../config';
import prisma from '../config/database';
import logger from '../config/logger';
import { ACCESS_TOKEN_COOKIE } from './cookieAuth';
import { isDatabaseUnavailableError, verifyFirebaseIdToken } from './firebaseAuth';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    firstName: string;
    lastName: string;
    organizationId?: string;
  };
}

function getConfiguredDeviceApiKeys(): Set<string> {
  const keys = new Set<string>();
  const primary = (process.env.IOT_DEVICE_API_KEY || '').trim();
  if (primary) keys.add(primary);

  const extra = (process.env.IOT_DEVICE_API_KEYS || '').split(',');
  for (const k of extra) {
    const trimmed = k.trim();
    if (trimmed) keys.add(trimmed);
  }

  if (process.env.NODE_ENV !== 'production') {
    const simKey = (process.env.SIMULATOR_API_KEY || '').trim();
    if (simKey) keys.add(simKey);
  }

  return keys;
}

export const authenticate = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    // Priority 0: Device API key authentication for IoT hardware/simulators (env-configured only)
    const apiKey = (req.headers['x-api-key'] || req.headers['x-device-key']) as string | undefined;
    const configuredKeys = getConfiguredDeviceApiKeys();
    if (apiKey && configuredKeys.has(apiKey)) {
      req.user = {
        id: 'system-iot-device',
        email: 'device@powerguard.internal',
        role: 'UTILITY_OFFICER',
        firstName: 'IoT',
        lastName: 'Device',
      };
      next();
      return;
    }

    let token: string | undefined;

    // Priority 1: Read access token from HttpOnly cookie
    if (req.cookies?.[ACCESS_TOKEN_COOKIE]) {
      token = req.cookies[ACCESS_TOKEN_COOKIE];
    }

    // Priority 2: Fall back to Authorization header (for API clients, mobile apps, etc.)
    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
      }
    }

    if (!token) {
      res.status(401).json({ success: false, error: 'Access token required' });
      return;
    }

    let lookupId: string | undefined;
    let lookupEmail: string | undefined;

    try {
      const decoded = jwt.verify(token, config.jwt.secret) as {
        id: string;
        email: string;
        role: string;
      };
      lookupId = decoded.id;
    } catch (jwtErr) {
      if (jwtErr instanceof jwt.TokenExpiredError) {
        res.status(401).json({ success: false, error: 'Token expired' });
        return;
      }
      if (!(jwtErr instanceof jwt.JsonWebTokenError)) {
        throw jwtErr;
      }
      const fbToken = await verifyFirebaseIdToken(token);
      lookupId = fbToken.uid;
      lookupEmail = fbToken.email?.toLowerCase();
    }

    const user = lookupEmail
      ? await prisma.user.findFirst({
          where: {
            OR: [
              { id: lookupId },
              { email: lookupEmail },
            ],
          },
          select: { id: true, email: true, roles: true, firstName: true, lastName: true, status: true, organizationId: true },
        })
      : await prisma.user.findUnique({
          where: { id: lookupId! },
          select: { id: true, email: true, roles: true, firstName: true, lastName: true, status: true, organizationId: true },
        });

    if (!user || user.status !== 'ACTIVE') {
      res.status(401).json({ success: false, error: 'User not found or inactive' });
      return;
    }

    // Role is always resolved authoritatively from the database, never from client-supplied claims or headers
    req.user = {
      id: user.id,
      email: user.email ?? '',
      role: user.roles[0]?.name || 'CONSUMER',
      firstName: user.firstName,
      lastName: user.lastName,
      organizationId: user.organizationId ?? undefined,
    };

    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ success: false, error: 'Token expired' });
      return;
    }
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ success: false, error: 'Invalid token' });
      return;
    }
    if (isDatabaseUnavailableError(error)) {
      logger.error('Database unavailable during authentication', { error });
      res.status(503).json({
        success: false,
        code: 'DATABASE_UNAVAILABLE',
        error: 'Database unavailable. PostgreSQL connection failed; verify the database server is running.',
      });
      return;
    }
    logger.error('Authentication error', { error });
    res.status(500).json({ success: false, error: 'Authentication failed' });
  }
};
