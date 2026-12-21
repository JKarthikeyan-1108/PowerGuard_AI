import { Router } from 'express';
import { billingController } from './billing.controller';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';

const router = Router();
router.use(authenticate);

/**
 * @swagger
 * /billing/tariffs:
 *   get:
 *     summary: List TNPDCL tariff schedules and active configurations
 *     tags: [Billing]
 */
router.get('/tariffs', authorize('ADMIN', 'UTILITY_OFFICER', 'CONSUMER'), billingController.getTariffPlans);

/**
 * @swagger
 * /billing/tariffs/versions:
 *   get:
 *     summary: List all immutable tariff versions with slab rules
 *     tags: [Billing]
 */
router.get(
  '/tariffs/versions',
  authorize('ADMIN', 'UTILITY_OFFICER', 'CONSUMER'),
  billingController.listTariffVersions
);

/**
 * @swagger
 * /billing/tariffs/versions:
 *   post:
 *     summary: Create a new draft TNPDCL tariff version (immutable history preserved)
 *     tags: [Billing]
 */
router.post('/tariffs/versions', authorize('ADMIN'), billingController.createTariffVersion);

/**
 * @swagger
 * /billing/tariffs/versions/{id}/approve:
 *   post:
 *     summary: Approve a draft tariff version and record regulatory verification audit
 *     tags: [Billing]
 */
router.post(
  '/tariffs/versions/:id/approve',
  authorize('ADMIN'),
  billingController.approveTariffVersion
);

/**
 * @swagger
 * /billing/tariffs/audit:
 *   get:
 *     summary: Retrieve tariff configuration and subsidy change audit trail
 *     tags: [Billing]
 */
router.get(
  '/tariffs/audit',
  authorize('ADMIN', 'UTILITY_OFFICER'),
  billingController.getTariffAuditHistory
);

/**
 * @swagger
 * /billing/calculate:
 *   post:
 *     summary: Calculate TNPDCL LT-IA Domestic tariff breakdown in integer paise / INR
 *     tags: [Billing]
 */
router.post(
  '/calculate',
  authorize('ADMIN', 'UTILITY_OFFICER', 'CONSUMER'),
  billingController.calculateTariff
);

/**
 * @swagger
 * /billing/estimate:
 *   get:
 *     summary: Get current cycle accrued bill estimate for authenticated consumer
 *     tags: [Billing]
 */
router.get('/estimate', authorize('CONSUMER', 'ADMIN', 'UTILITY_OFFICER'), billingController.getCurrentEstimate);
router.get(
  '/consumer/:consumerId/estimate',
  authorize('CONSUMER', 'ADMIN', 'UTILITY_OFFICER'),
  billingController.getCurrentEstimate
);

/**
 * @swagger
 * /billing/predict:
 *   get:
 *     summary: Run Current e-Bill Predictor (AI units + deterministic TNPDCL INR tariff + alerts)
 *     tags: [Billing]
 */
router.get('/predict', authorize('CONSUMER', 'ADMIN', 'UTILITY_OFFICER'), billingController.predictFinalEBill);
router.get(
  '/consumer/:consumerId/predict',
  authorize('CONSUMER', 'ADMIN', 'UTILITY_OFFICER'),
  billingController.predictFinalEBill
);

/**
 * @swagger
 * /billing/predictions/{consumerId}:
 *   get:
 *     summary: Retrieve bi-monthly bill prediction history for an owned consumer
 *     tags: [Billing]
 */
router.get(
  '/predictions/:consumerId',
  authorize('CONSUMER', 'ADMIN', 'UTILITY_OFFICER'),
  billingController.getPredictionHistory
);

/**
 * @swagger
 * /billing/reconcile:
 *   post:
 *     summary: Reconcile actual utility bill against estimated/predicted cycle bill
 *     tags: [Billing]
 */
router.post(
  '/reconcile',
  authorize('CONSUMER', 'ADMIN', 'UTILITY_OFFICER'),
  billingController.reconcileBill
);

/**
 * @swagger
 * /billing/consumer/{consumerId}/budget:
 *   patch:
 *     summary: Configure bi-monthly consumer INR budget threshold
 *     tags: [Billing]
 */
router.patch(
  '/consumer/:consumerId/budget',
  authorize('CONSUMER', 'ADMIN'),
  billingController.updateBudget
);

/**
 * @swagger
 * /billing/meters/{meterId}/lifecycle:
 *   post:
 *     summary: Record PZEM-004T restart (consumers/officers/admins) or counter reset, meter replacement, or cycle boundary (admins/officers only)
 *     tags: [Billing]
 */
router.post(
  '/meters/:meterId/lifecycle',
  authorize('CONSUMER', 'ADMIN', 'UTILITY_OFFICER'),
  billingController.recordMeterLifecycleEvent
);

/**
 * @swagger
 * /billing/consumer/{consumerId}:
 *   get:
 *     summary: Get consumer bi-monthly bills (consumer ownership enforced)
 *     tags: [Billing]
 */
router.get(
  '/consumer/:consumerId',
  authorize('CONSUMER', 'ADMIN', 'UTILITY_OFFICER'),
  billingController.getConsumerBills
);

// Admin batch billing generation
router.post('/generate', authorize('ADMIN'), billingController.generateBills);

export default router;
