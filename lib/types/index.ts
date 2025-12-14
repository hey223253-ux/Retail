// Core conversation types

export type ChannelType = 'web' | 'mobile' | 'whatsapp' | 'kiosk' | 'voice';

export interface ChannelContext {
  channelId: string;
  channelType: ChannelType;
  customerId: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

export interface ConversationSession {
  id: string;
  channelContext: ChannelContext;
  createdAt: Date;
  updatedAt: Date;
  status: 'active' | 'paused' | 'closed' | 'error';
  currentChannel: string;
  sessionData?: Record<string, unknown>;
}

export interface ConversationEvent {
  id: string;
  sessionId: string;
  timestamp: Date;
  type: 'user_input' | 'agent_response' | 'channel_switch' | 'system';
  channelType: ChannelType;
  content: string;
  metadata?: Record<string, unknown>;
  workerRouted?: string;
}

export interface WorkerRoute {
  workerId: string;
  confidence: number;
  reason: string;
  fallback?: boolean;
}

export interface TaskQueueItem {
  id: string;
  sessionId: string;
  type: 'intent_classification' | 'worker_routing' | 'response_generation';
  payload: Record<string, unknown>;
  priority: number;
  createdAt: Date;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  maxRetries: number;
  retryCount: number;
}

export interface SalesAgentConfig {
  maxConcurrentTasks: number;
  defaultWorkerId: string;
  intentClassificationTimeout: number;
  responseGenerationTimeout: number;
  enableLogging: boolean;
}

export interface ChannelAdapter {
  channelType: ChannelType;
  deliverMessage(sessionId: string, message: string): Promise<void>;
  getChannelInfo(): Promise<Record<string, unknown>>;
  isHealthy(): Promise<boolean>;
}