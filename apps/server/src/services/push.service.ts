import axios from 'axios';
import { GoogleAuth } from 'google-auth-library';
import prisma from '../config/database';
import logger from '../config/logger';

/**
 * Lightweight FCM HTTP v1 dispatcher using google-auth-library (already installed).
 * No-ops gracefully when Firebase service-account env vars are not configured.
 */
export class PushService {
  private auth: GoogleAuth | null = null;

  private getProjectId(): string | undefined {
    return process.env.FIREBASE_PROJECT_ID;
  }

  private getAuthClient(): GoogleAuth | null {
    const projectId = this.getProjectId();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      return null;
    }

    if (!this.auth) {
      this.auth = new GoogleAuth({
        credentials: {
          client_email: clientEmail,
          private_key: privateKey,
        },
        scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
      });
    }
    return this.auth;
  }

  async sendToUser(userId: string, title: string, body: string, data?: Record<string, string>): Promise<void> {
    try {
      const tokenSetting = await prisma.setting.findUnique({
        where: {
          key_scope_userId: {
            key: 'fcm_token',
            scope: 'user',
            userId,
          },
        },
      });

      if (!tokenSetting?.value) return;
      await this.sendToToken(tokenSetting.value, title, body, data);
    } catch (error: any) {
      logger.warn(`[PushService] Failed sending push to user ${userId}: ${error.message}`);
    }
  }

  async sendToToken(token: string, title: string, body: string, data?: Record<string, string>): Promise<boolean> {
    const authClient = this.getAuthClient();
    const projectId = this.getProjectId();
    if (!authClient || !projectId) {
      return false;
    }

    const accessToken = await authClient.getAccessToken();
    if (!accessToken) {
      return false;
    }

    await axios.post(
      `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
      {
        message: {
          token,
          notification: { title, body },
          data: data || {},
          android: {
            priority: 'high',
          },
        },
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: 5000,
      }
    );
    return true;
  }
}

export const pushService = new PushService();
