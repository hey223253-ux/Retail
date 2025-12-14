export class MockServiceError extends Error {
  code: string;
  status: number;
  details?: unknown;
  retryable?: boolean;

  constructor(args: {
    code: string;
    message: string;
    status: number;
    details?: unknown;
    retryable?: boolean;
  }) {
    super(args.message);
    this.code = args.code;
    this.status = args.status;
    this.details = args.details;
    this.retryable = args.retryable;
  }
}
