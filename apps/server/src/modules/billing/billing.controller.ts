import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../../middleware/authenticate';
import { AppError } from '../../middleware/errorHandler';
import { billingService } from './billing.service';
import { tariffVersionService } from './tariff.service';

const slabSchema = z.object({
  branch: z.enum(['LOW_UPTO_500', 'HIGH_ABOVE_500']),
  fromUnit: z.number().int().min(0),
  toUnit: z.number().int().min(1).nullable(),
  ratePaise: z.number().int().min(0),
  isFreeSlab: z.boolean().default(false),
  sortOrder: z.number().int().min(1),
});

const createTariffVersionSchema = z.object({
  code: z.string().min(3).max(64).optional(),
  name: z.string().min(3).max(191),
  state: z.string().default('Tamil Nadu'),
  discom: z.string().default('TNPDCL'),
  consumerCategory: z.string().default('LT-IA Domestic'),
  billingFrequency: z.string().default('BI_MONTHLY'),
  effectiveFrom: z.string().min(4),
  effectiveTo: z.string().nullable().optional(),
  fixedChargePaise: z.number().int().min(0).default(0),
  taxRateBps: z.number().int().min(0).max(5000).default(0),
  lowBranchMaxUnits: z.number().int().min(1).default(500),
  lowBranchFreeUnits: z.number().int().min(0).default(200),
  highBranchFreeUnits: z.number().int().min(0).default(100),
  regulatoryOrderRef: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  verificationStatus: z
    .enum(['PENDING_REGULATORY_VERIFICATION', 'VERIFIED', 'SUPERSEDED'])
    .optional(),
  slabs: z.array(slabSchema).min(2),
});

const approveTariffSchema = z.object({
  regulatoryOrderRef: z.string().min(2).optional(),
  verificationStatus: z.enum(['PENDING_REGULATORY_VERIFICATION', 'VERIFIED']).optional(),
  notes: z.string().optional(),
});

const calculateSchema = z.object({
  totalUnitsKwh: z.number().min(0).max(1000000),
  consumerCategory: z.string().optional(),
  tariffVersionId: z.string().optional(),
  effectiveDate: z.string().optional(),
  unitRoundingMode: z
    .enum(['EXACT_DECIMAL', 'FLOOR_UNIT', 'CEIL_UNIT', 'NEAREST_UNIT'])
    .optional(),
});

const reconcileSchema = z.object({
  billId: z.string().optional(),
  consumerId: z.string().optional(),
  cycleStart: z.string().optional(),
  cycleEnd: z.string().optional(),
  actualAmountInr: z.number().min(0),
  actualUnitsKwh: z.number().min(0).optional(),
  notes: z.string().max(1000).optional(),
});

const budgetSchema = z.object({
  budgetInr: z.number().min(0).nullable(),
});

const lifecycleSchema = z.object({
  eventType: z.enum(['DEVICE_RESTART', 'METER_REPLACEMENT', 'COUNTER_RESET', 'CYCLE_BOUNDARY']),
  previousReadingKwh: z.number().min(0).optional(),
  newBaselineKwh: z.number().min(0).optional(),
  effectiveAt: z.string().optional(),
  notes: z.string().max(500).optional(),
});

const generateBillsSchema = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

const cycleQuerySchema = z
  .object({
    meterId: z.string().min(1).optional(),
    cycleStart: z
      .string()
      .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid cycleStart date')
      .optional(),
    cycleEnd: z
      .string()
      .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid cycleEnd date')
      .optional(),
    tariffVersionId: z.string().min(1).optional(),
    allowSimulated: z.enum(['true', 'false']).optional(),
    allowCached: z.enum(['true', 'false']).optional(),
    unitRoundingMode: z
      .enum(['EXACT_DECIMAL', 'FLOOR_UNIT', 'CEIL_UNIT', 'NEAREST_UNIT'])
      .optional(),
  })
  .refine(
    (data) =>
      !data.cycleStart ||
      !data.cycleEnd ||
      new Date(data.cycleEnd).getTime() > new Date(data.cycleStart).getTime(),
    'cycleEnd must be after cycleStart'
  );

const historyLimitSchema = z.object({
  limit: z
    .string()
    .trim()
    .regex(/^\d+$/, 'limit must be an integer between 1 and 100')
    .transform((v) => Number(v))
    .refine((n) => Number.isInteger(n) && n >= 1 && n <= 100, 'limit must be an integer between 1 and 100')
    .optional(),
});

function requireUser(req: AuthRequest) {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }
  return req.user;
}

export class BillingController {
  public generateBills = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = generateBillsSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        throw new AppError(parsed.error.errors.map((e) => e.message).join('; '), 400);
      }
      const now = new Date();
      const data = await billingService.generateAllBills(
        parsed.data.month ?? now.getUTCMonth() + 1,
        parsed.data.year ?? now.getUTCFullYear()
      );
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public getConsumerBills = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      const consumer = await billingService.resolveAndAuthorizeConsumer(
        user,
        req.params.consumerId as string
      );
      const data = await billingService.getConsumerBills(consumer.id);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public getTariffPlans = async (_req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await billingService.getTariffPlans();
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public calculateTariff = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      requireUser(req);
      const parsed = calculateSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.errors.map((e) => e.message).join('; '), 400);
      }
      const data = await billingService.calculateTariff(parsed.data);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public getCurrentEstimate = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      const parsedQuery = cycleQuerySchema.safeParse(req.query);
      if (!parsedQuery.success) {
        throw new AppError(parsedQuery.error.errors.map((e) => e.message).join('; '), 400);
      }
      const consumerId = (req.params.consumerId as string) || 'me';
      const data = await billingService.getCurrentCycleEstimate({
        requestUser: user,
        consumerId,
        meterId: parsedQuery.data.meterId,
        cycleStart: parsedQuery.data.cycleStart,
        cycleEnd: parsedQuery.data.cycleEnd,
        tariffVersionId: parsedQuery.data.tariffVersionId,
        allowSimulated: parsedQuery.data.allowSimulated === 'true',
        allowCached: parsedQuery.data.allowCached !== 'false',
        unitRoundingMode: parsedQuery.data.unitRoundingMode,
      });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public predictFinalEBill = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      const parsedQuery = cycleQuerySchema.safeParse(req.query);
      if (!parsedQuery.success) {
        throw new AppError(parsedQuery.error.errors.map((e) => e.message).join('; '), 400);
      }
      const consumerId = (req.params.consumerId as string) || 'me';
      const data = await billingService.predictCycleEBill({
        requestUser: user,
        consumerId,
        meterId: parsedQuery.data.meterId,
        cycleStart: parsedQuery.data.cycleStart,
        cycleEnd: parsedQuery.data.cycleEnd,
        tariffVersionId: parsedQuery.data.tariffVersionId,
        allowSimulated: parsedQuery.data.allowSimulated === 'true',
        allowCached: parsedQuery.data.allowCached !== 'false',
        unitRoundingMode: parsedQuery.data.unitRoundingMode,
      });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public getPredictionHistory = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      const parsedLimit = historyLimitSchema.safeParse(req.query);
      if (!parsedLimit.success) {
        throw new AppError(parsedLimit.error.errors.map((e) => e.message).join('; '), 400);
      }
      const consumerId = (req.params.consumerId as string) || 'me';
      const data = await billingService.getPredictionHistory(
        user,
        consumerId,
        parsedLimit.data.limit ?? 25
      );
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public reconcileBill = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      const parsed = reconcileSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.errors.map((e) => e.message).join('; '), 400);
      }
      const data = await billingService.reconcileBill({
        requestUser: user,
        ...parsed.data,
      });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public updateBudget = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      const parsed = budgetSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.errors.map((e) => e.message).join('; '), 400);
      }
      const consumerId = (req.params.consumerId as string) || 'me';
      const data = await billingService.updateConsumerBudget(user, consumerId, parsed.data.budgetInr);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public recordMeterLifecycleEvent = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const user = requireUser(req);
      const parsed = lifecycleSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.errors.map((e) => e.message).join('; '), 400);
      }
      const data = await billingService.recordMeterLifecycleEvent({
        requestUser: user,
        meterId: req.params.meterId as string,
        ...parsed.data,
      });
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public listTariffVersions = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      requireUser(req);
      const category = req.query.category as string | undefined;
      const data = await tariffVersionService.listTariffVersions(category);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public createTariffVersion = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      const parsed = createTariffVersionSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(parsed.error.errors.map((e) => e.message).join('; '), 400);
      }
      const data = await tariffVersionService.createTariffVersion(parsed.data, user.id);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public approveTariffVersion = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      const parsed = approveTariffSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        throw new AppError(parsed.error.errors.map((e) => e.message).join('; '), 400);
      }
      const data = await tariffVersionService.approveTariffVersion(req.params.id as string, {
        approvedBy: user.id,
        ...parsed.data,
      });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  public getTariffAuditHistory = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      requireUser(req);
      const tariffVersionId = req.query.tariffVersionId as string | undefined;
      const data = await tariffVersionService.getTariffAuditHistory(tariffVersionId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };
}

export const billingController = new BillingController();
