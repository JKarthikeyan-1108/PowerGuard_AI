import http from 'http';
import app from './app';
import config from './config';
import logger from './config/logger';
import { initSocketIO } from './socket';
import { initMQTTSubscriber } from './services/mqtt.service';
import { schedulerService } from './services/scheduler.service';
const server = http.createServer(app);

// Initialize Socket.IO
initSocketIO(server);

// Initialize optional MQTT Subscriber (disabled cleanly in cloud Supabase-only mode unless configured)
const mqttClient = config.features.enableMqtt
  ? initMQTTSubscriber(config.mqtt.brokerUrl)
  : null;
if (!mqttClient) {
  logger.info('MQTT subscriber disabled (set MQTT_BROKER_URL or ENABLE_MQTT=true to enable)');
}

// Initialize optional Legacy Scheduler (disabled in production unless explicitly enabled)
if (config.features.enableLegacyScheduler) {
  schedulerService.start();
} else {
  logger.info('Legacy scheduler disabled (set ENABLE_LEGACY_SCHEDULER=true to enable)');
}

// Start server (bind 0.0.0.0 for Railway and container runtimes)
server.listen(config.port, '0.0.0.0', () => {
  const displayHost = config.nodeEnv === 'production' ? '0.0.0.0' : 'localhost';
  logger.info(`⚡ PowerGuard Server running on 0.0.0.0:${config.port}`);
  logger.info(`📡 Environment: ${config.nodeEnv}`);
  logger.info(`🔗 API: http://${displayHost}:${config.port}/api`);
  logger.info(`❤️  Health: http://${displayHost}:${config.port}/health`);
});

// Graceful shutdown
const gracefulShutdown = (signal: string) => {
  logger.info(`${signal} received. Starting graceful shutdown...`);
  if (mqttClient) {
    mqttClient.end(true);
  }
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Rejection:', reason);
});
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});
