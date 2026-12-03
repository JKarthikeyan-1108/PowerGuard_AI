import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../middleware/authenticate';
import { copilotService } from './copilot.service';

export class CopilotController {
  
  public handleChat = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { message, history } = req.body ?? {};
      const user = req.user;
      
      if (!user) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ success: false, error: 'Message must be a non-empty string' });
        return;
      }
      
      const response = await copilotService.generateChatResponse(
        user.id,
        user.role,
        req.tenantId || null,
        message.trim(),
        Array.isArray(history) ? history : []
      );
      
      res.json({ success: true, response });
    } catch (error) {
      next(error);
    }
  };
}

export const copilotController = new CopilotController();
