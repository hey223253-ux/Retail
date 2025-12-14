import { ChannelAdapter, ChannelType } from '../types';
import { ConversationStore } from '../db/ConversationStore';
import { ChannelContext } from '../types';

// Channel adapters for different platforms
class WebChannelAdapter implements ChannelAdapter {
  channelType: ChannelType = 'web';

  async deliverMessage(sessionId: string, message: string): Promise<void> {
    console.log(`[Web Channel] Delivering message to session ${sessionId}: ${message}`);
    // Implementation would integrate with websockets or HTTP push
  }

  async getChannelInfo(): Promise<Record<string, unknown>> {
    return {
      type: this.channelType,
      capabilities: ['text', 'rich_media'],
      status: 'online'
    };
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }
}

class MobileChannelAdapter implements ChannelAdapter {
  channelType: ChannelType = 'mobile';

  async deliverMessage(sessionId: string, message: string): Promise<void> {
    console.log(`[Mobile Channel] Delivering message to session ${sessionId}: ${message}`);
    // Implementation would send push notifications or SMS
  }

  async getChannelInfo(): Promise<Record<string, unknown>> {
    return {
      type: this.channelType,
      capabilities: ['text', 'push_notification'],
      status: 'online'
    };
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }
}

class WhatsAppChannelAdapter implements ChannelAdapter {
  channelType: ChannelType = 'whatsapp';

  async deliverMessage(sessionId: string, message: string): Promise<void> {
    console.log(`[WhatsApp Channel] Delivering message to session ${sessionId}: ${message}`);
    // Implementation would use WhatsApp Business API
  }

  async getChannelInfo(): Promise<Record<string, unknown>> {
    return {
      type: this.channelType,
      capabilities: ['text', 'media'],
      status: 'online'
    };
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }
}

class VoiceChannelAdapter implements ChannelAdapter {
  channelType: ChannelType = 'voice';

  async deliverMessage(sessionId: string, message: string): Promise<void> {
    console.log(`[Voice Channel] Delivering message to session ${sessionId}: ${message}`);
    // Implementation would use text-to-speech services
  }

  async getChannelInfo(): Promise<Record<string, unknown>> {
    return {
      type: this.channelType,
      capabilities: ['speech', 'dtmf'],
      status: 'online'
    };
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }
}

export class ChannelManager {
  private store: ConversationStore;
  private adapters: Map<ChannelType, ChannelAdapter>;
  private channelSessions: Map<string, { sessionId: string; channelType: ChannelType }>;

  constructor(store: ConversationStore) {
    this.store = store;
    this.adapters = new Map();
    this.channelSessions = new Map();

    // Register default adapters
    this.registerAdapter(new WebChannelAdapter());
    this.registerAdapter(new MobileChannelAdapter());
    this.registerAdapter(new WhatsAppChannelAdapter());
    this.registerAdapter(new VoiceChannelAdapter());
    // Note: Kiosk adapter would be added similarly
  }

  registerAdapter(adapter: ChannelAdapter): void {
    this.adapters.set(adapter.channelType, adapter);
    console.log(`[ChannelManager] Registered adapter for ${adapter.channelType}`);
  }

  getAdapter(channelType: ChannelType): ChannelAdapter | undefined {
    return this.adapters.get(channelType);
  }

  async createOrResumeSession(channelContext: ChannelContext): Promise<string> {
    // Check for existing active session for this customer
    const existingSessions = this.store.getSessionsByCustomer(channelContext.customerId);
    const activeSession = existingSessions.find(s => s.status === 'active');

    if (activeSession) {
      console.log(`[ChannelManager] Resuming existing session ${activeSession.id} for customer ${channelContext.customerId}`);
      return activeSession.id;
    }

    // Create new session
    const session = this.store.createSession(channelContext);
    this.channelSessions.set(channelContext.channelId, {
      sessionId: session.id,
      channelType: session.channelContext.channelType
    });

    console.log(`[ChannelManager] Created new session ${session.id} for customer ${channelContext.customerId}`);
    return session.id;
  }

  async switchChannel(sessionId: string, newChannelType: ChannelType, channelId: string): Promise<boolean> {
    const session = this.store.getSession(sessionId);
    if (!session) {
      console.error(`[ChannelManager] Session ${sessionId} not found for channel switch`);
      return false;
    }

    const newAdapter = this.getAdapter(newChannelType);
    if (!newAdapter) {
      console.error(`[ChannelManager] No adapter found for channel type ${newChannelType}`);
      return false;
    }

    if (!await newAdapter.isHealthy()) {
      console.error(`[ChannelManager] Channel adapter ${newChannelType} is not healthy`);
      return false;
    }

    // Update session and log channel switch event
    const updatedSession = this.store.switchChannel(sessionId, newChannelType);
    if (!updatedSession) {
      console.error(`[ChannelManager] Failed to update session ${sessionId}`);
      return false;
    }

    this.store.logEvent({
      sessionId,
      timestamp: new Date(),
      type: 'channel_switch',
      channelType: newChannelType,
      content: `Switched from ${session.currentChannel} to ${newChannelType}`
    });

    this.channelSessions.set(channelId, { sessionId, channelType: newChannelType });

    console.log(`[ChannelManager] Successfully switched session ${sessionId} from ${session.currentChannel} to ${newChannelType}`);
    return true;
  }

  async deliverMessage(sessionId: string, message: string): Promise<boolean> {
    const session = this.store.getSession(sessionId);
    if (!session) {
      console.error(`[ChannelManager] Session ${sessionId} not found for message delivery`);
      return false;
    }

    const adapter = this.getAdapter(session.currentChannel);
    if (!adapter) {
      console.error(`[ChannelManager] No adapter found for channel ${session.currentChannel}`);
      return false;
    }

    try {
      await adapter.deliverMessage(sessionId, message);
      console.log(`[ChannelManager] Successfully delivered message to session ${sessionId} via ${session.currentChannel}`);
      return true;
    } catch (error) {
      console.error(`[ChannelManager] Failed to deliver message to session ${sessionId}:`, error);
      return false;
    }
  }

  getChannelInfo(channelType: ChannelType): Promise<Record<string, unknown>> {
    const adapter = this.getAdapter(channelType);
    if (!adapter) {
      return Promise.resolve({ error: `No adapter found for channel type ${channelType}` });
    }
    return adapter.getChannelInfo();
  }

  getSessionForChannel(channelId: string): { sessionId: string; channelType: ChannelType } | undefined {
    return this.channelSessions.get(channelId);
  }

  async getAllChannelStatuses(): Promise<Record<string, unknown>> {
    const statuses: Record<string, unknown> = {};
    
    for (const [channelType, adapter] of this.adapters.entries()) {
      statuses[channelType] = {
        adapter: await adapter.getChannelInfo(),
        healthy: await adapter.isHealthy()
      };
    }
    
    return statuses;
  }
}