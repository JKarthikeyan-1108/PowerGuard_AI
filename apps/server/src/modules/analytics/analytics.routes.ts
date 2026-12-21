import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { analyticsController } from './analytics.controller';

const router = Router();

router.use(authenticate);

// GET /api/analytics/overview — Overview metrics for dashboard (consumer-scoped for CONSUMER)
router.get('/overview', authorize('ADMIN', 'UTILITY_OFFICER', 'CONSUMER'), analyticsController.getDashboardOverview);

// GET /api/analytics/theft-heatmap — Geo-data for theft risks (utility/admin only)
router.get('/theft-heatmap', authorize('ADMIN', 'UTILITY_OFFICER'), analyticsController.getTheftHeatmap);

// GET /api/analytics/forecast — Demand forecast data (utility/admin only)
router.get('/forecast', authorize('ADMIN', 'UTILITY_OFFICER'), analyticsController.getForecast);

// GET /api/analytics/consumer/realtime-power
router.get('/consumer/realtime-power', authorize('ADMIN', 'UTILITY_OFFICER', 'CONSUMER'), analyticsController.getConsumerRealtimePower);

// GET /api/analytics/consumer/consumption
router.get('/consumer/consumption', authorize('ADMIN', 'UTILITY_OFFICER', 'CONSUMER'), analyticsController.getConsumerConsumptionHistory);

// GET /api/analytics/consumer/bills
router.get('/consumer/bills', authorize('ADMIN', 'UTILITY_OFFICER', 'CONSUMER'), analyticsController.getConsumerBillHistory);

// GET /api/analytics/consumer/recommendations
router.get('/consumer/recommendations', authorize('ADMIN', 'UTILITY_OFFICER', 'CONSUMER'), analyticsController.getConsumerRecommendations);

// GET /api/analytics/theft-alerts (utility/admin only)
router.get('/theft-alerts', authorize('ADMIN', 'UTILITY_OFFICER'), analyticsController.getActiveTheftAlerts);

// GET /api/analytics/utility/charts (utility/admin only)
router.get('/utility/charts', authorize('ADMIN', 'UTILITY_OFFICER'), analyticsController.getUtilityCharts);

export default router;
