// Augment Express Request to carry correlationId set by the correlation middleware
declare global {
  namespace Express {
    interface Request {
      correlationId: string;
    }
  }
}

export {};
