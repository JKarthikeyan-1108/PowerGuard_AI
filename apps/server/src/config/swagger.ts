import swaggerJSDoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { Express } from 'express';
import config from './index';

const options: swaggerJSDoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'PowerGuard API',
      version: '1.0.0',
      description: 'API documentation for PowerGuard Enterprise Energy Management Platform',
    },
    servers: [
      {
        url: process.env.PUBLIC_SERVER_URL
          ? `${process.env.PUBLIC_SERVER_URL.replace(/\/+$/, '')}/api`
          : config.nodeEnv === 'production'
            ? '/api'
            : `http://localhost:${config.port}/api`,
        description: config.nodeEnv === 'production' ? 'Production API' : 'Development server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
  },
  apis: ['./src/modules/**/*.routes.ts', './src/modules/**/*.types.ts'],
};

const swaggerSpec = swaggerJSDoc(options);

export const setupSwagger = (app: Express) => {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
};
