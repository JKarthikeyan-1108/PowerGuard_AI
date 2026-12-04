import { Request, Response, NextFunction } from 'express';
import { reportsService } from './reports.service';

export class ReportsController {
  async downloadReport(req: Request, res: Response, next: NextFunction) {
    try {
      const { buffer, contentType, filename } = await reportsService.generateReport(req.query);
      
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
      res.send(buffer);
    } catch (error) {
      next(error);
    }
  }

  async scheduleReport(req: Request, res: Response, next: NextFunction) {
    try {
      const { frequency } = req.body ?? {}; // 'DAILY', 'WEEKLY', 'MONTHLY'
      if (!frequency || !['DAILY', 'WEEKLY', 'MONTHLY'].includes(String(frequency))) {
        res.status(400).json({ success: false, error: 'frequency must be DAILY, WEEKLY, or MONTHLY' });
        return;
      }
      // Mock saving logic
      res.json({ success: true, message: `Successfully subscribed to ${frequency} reports` });
    } catch (error) {
      next(error);
    }
  }
}

export const reportsController = new ReportsController();
