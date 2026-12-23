import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger';
import { isDatabaseUnavailableError } from './firebaseAuth';

export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;

  constructor(message: string, statusCode: number = 500, isOperational: boolean = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const errorHandler = (err: Error | AppError, req: Request, res: Response, _next: NextFunction): void => {
  const errWithType = err as Error & { type?: string; status?: number };
  if (errWithType.type === 'entity.parse.failed' || (err instanceof SyntaxError && errWithType.status === 400)) {
    res.status(400).json({
      success: false,
      error: 'Invalid JSON payload',
    });
    return;
  }

  if (errWithType.type === 'entity.too.large' || errWithType.status === 413) {
    res.status(413).json({
      success: false,
      error: 'Payload too large',
    });
    return;
  }

  if (err instanceof AppError) {
    logger.warn(`AppError: ${err.message}`, {
      statusCode: err.statusCode,
      path: req.path,
      method: req.method,
    });

    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    });
    return;
  }

  if (isDatabaseUnavailableError(err)) {
    logger.error('Database unavailable', {
      error: err.message,
      path: req.path,
      method: req.method,
    });

    res.status(503).json({
      success: false,
      code: 'DATABASE_UNAVAILABLE',
      error: 'Database unavailable. Cannot connect to PostgreSQL server.',
    });
    return;
  }

  logger.error('Unhandled error', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  res.status(500).json({
    success: false,
    error: 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { 
      message: err.message,
      stack: err.stack,
    }),
  });
};

export const notFoundHandler = (req: Request, res: Response): void => {
  res.status(404).json({
    success: false,
    error: 'Not found',
    path: req.originalUrl,
  });
};
