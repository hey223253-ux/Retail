import { beforeAll, afterEach, afterAll, vi } from 'vitest';
import { promises as fs } from 'fs';
import { join } from 'path';

// Mock console methods for cleaner test output
beforeAll(() => {
  // Preserve console.error and console.log for debugging
  const originalConsoleError = console.error;
  
  // Mock console methods to reduce noise in tests
  global.console = {
    ...console,
    log: vi.fn(),
    error: originalConsoleError,
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn()
  };
});

afterEach(() => {
  vi.clearAllMocks();
});

afterAll(async () => {
  // Clean up any test databases
  const testDbPath = join(process.cwd(), 'test_conversations.db');
  try {
    await fs.unlink(testDbPath);
  } catch {
    // File might not exist, that's fine
  }
});