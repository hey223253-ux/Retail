import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ChannelManager } from '../lib/channels/ChannelManager';
import { ConversationStore } from '../lib/db/ConversationStore';
import { ChannelContext } from '../lib/types';

describe('ChannelManager', () => {
  let store: ConversationStore;
  let channelManager: ChannelManager;

  beforeEach(() => {
    store = new ConversationStore(':memory:');
    channelManager = new ChannelManager(store);
  });

  describe('Channel Adapter Registry', () => {
    it('should register and retrieve channel adapters', () => {
      const mockAdapter = {
        channelType: 'custom' as const,
        deliverMessage: vi.fn().mockResolvedValue(undefined),
        getChannelInfo: vi.fn().mockResolvedValue({ status: 'online' }),
        isHealthy: vi.fn().mockResolvedValue(true)
      };

      channelManager.registerAdapter(mockAdapter);
      const retrievedAdapter = channelManager.getAdapter('custom');

      expect(retrievedAdapter).toBeDefined();
      expect(retrievedAdapter).toBe(mockAdapter);
    });

    it('should return undefined for non-existent channel adapter', () => {
      const adapter = channelManager.getAdapter('non_existent_channel');
      expect(adapter).toBeUndefined();
    });

    it('should have default adapters registered', () => {
      expect(channelManager.getAdapter('web')).toBeDefined();
      expect(channelManager.getAdapter('mobile')).toBeDefined();
      expect(channelManager.getAdapter('whatsapp')).toBeDefined();
      expect(channelManager.getAdapter('voice')).toBeDefined();
    });
  });

  describe('Session Creation and Resumption', () => {
    it('should create a new session for first-time customer', async () => {
      const channelContext: ChannelContext = {
        channelId: 'web_user_123',
        channelType: 'web',
        customerId: 'customer_456',
        userAgent: 'Mozilla/5.0 (Test Browser)'
      };

      const sessionId = await channelManager.createOrResumeSession(channelContext);

      expect(sessionId).toBeDefined();
      expect(sessionId).toMatch(/^session_/);

      // Verify session was created in store
      const session = store.getSession(sessionId);
      expect(session).not.toBeNull();
      expect(session!.channelContext).toEqual(channelContext);
      expect(session!.status).toBe('active');
    });

    it('should resume existing active session for returning customer', async () => {
      const customerId = 'customer_123';
      
      // Create initial session
      const initialContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId,
        userAgent: 'Browser 1'
      };
      
      const firstSessionId = await channelManager.createOrResumeSession(initialContext);
      
      // Create session for same customer but different channel
      const newContext: ChannelContext = {
        channelId: 'mobile_456',
        channelType: 'mobile',
        customerId,
        userAgent: 'Mobile Device'
      };
      
      const resumedSessionId = await channelManager.createOrResumeSession(newContext);
      
      // Should return the existing session ID, not create a new one
      expect(resumedSessionId).toBe(firstSessionId);
      
      // Verify original session data is preserved
      const session = store.getSession(firstSessionId);
      expect(session).not.toBeNull();
      expect(session!.channelContext.customerId).toBe(customerId);
    });

    it('should create new session when existing sessions are closed', async () => {
      const customerId = 'customer_789';
      
      // Create and close a session
      const initialContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId
      };
      
      const firstSessionId = await channelManager.createOrResumeSession(initialContext);
      store.updateSession(firstSessionId, { status: 'closed' });
      
      // Create new session for same customer
      const newContext: ChannelContext = {
        channelId: 'mobile_456',
        channelType: 'mobile',
        customerId
      };
      
      const newSessionId = await channelManager.createOrResumeSession(newContext);
      
      // Should create new session since existing one is closed
      expect(newSessionId).not.toBe(firstSessionId);
      expect(newSessionId).toMatch(/^session_/);
    });
  });

  describe('Channel Switching', () => {
    let sessionId: string;

    beforeEach(async () => {
      const channelContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };
      
      sessionId = await channelManager.createOrResumeSession(channelContext);
    });

    it('should successfully switch channels for active session', async () => {
      const newChannelId = 'mobile_789';
      const success = await channelManager.switchChannel(sessionId, 'mobile', newChannelId);

      expect(success).toBe(true);

      // Verify session was updated
      const session = store.getSession(sessionId);
      expect(session).not.toBeNull();
      expect(session!.currentChannel).toBe('mobile');
      expect(session!.channelContext.channelType).toBe('mobile');

      // Verify channel switch event was logged
      const events = store.getEventHistory(sessionId);
      const switchEvent = events.find(e => e.type === 'channel_switch');
      expect(switchEvent).toBeDefined();
      expect(switchEvent!.content).toContain('Switched from web to mobile');
    });

    it('should fail to switch to non-existent channel type', async () => {
      const success = await channelManager.switchChannel(sessionId, 'non_existent_channel', 'test_123');
      expect(success).toBe(false);
    });

    it('should fail to switch channel for non-existent session', async () => {
      const success = await channelManager.switchChannel('non_existent_session', 'mobile', 'test_123');
      expect(success).toBe(false);
    });

    it('should track channel session mappings', () => {
      const sessionMapping = channelManager.getSessionForChannel('web_123');
      expect(sessionMapping).toEqual({
        sessionId,
        channelType: 'web'
      });

      // Test non-existent channel
      const nonExistentMapping = channelManager.getSessionForChannel('non_existent_channel');
      expect(nonExistentMapping).toBeUndefined();
    });
  });

  describe('Message Delivery', () => {
    let sessionId: string;

    beforeEach(async () => {
      const channelContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };
      
      sessionId = await channelManager.createOrResumeSession(channelContext);
    });

    it('should successfully deliver message through correct channel', async () => {
      const message = 'Hello, this is a test message';
      const success = await channelManager.deliverMessage(sessionId, message);

      expect(success).toBe(true);
    });

    it('should fail to deliver message for non-existent session', async () => {
      const success = await channelManager.deliverMessage('non_existent_session', 'test message');
      expect(success).toBe(false);
    });

    it('should fail to deliver message when no adapter found', async () => {
      // Switch to a non-existent channel type
      store.updateSession(sessionId, { 
        currentChannel: 'unknown_channel',
        channelContext: {
          channelId: 'test_123',
          channelType: 'unknown_channel',
          customerId: 'customer_456'
        }
      });

      const success = await channelManager.deliverMessage(sessionId, 'test message');
      expect(success).toBe(false);
    });
  });

  describe('Channel Health and Status', () => {
    it('should get channel information for valid channel type', async () => {
      const channelInfo = await channelManager.getChannelInfo('web');
      
      expect(channelInfo).toEqual(
        expect.objectContaining({
          type: 'web',
          capabilities: expect.arrayContaining(['text', 'rich_media']),
          status: 'online'
        })
      );
    });

    it('should return error for non-existent channel type', async () => {
      const channelInfo = await channelManager.getChannelInfo('non_existent');
      
      expect(channelInfo).toEqual(
        expect.objectContaining({
          error: 'No adapter found for channel type non_existent'
        })
      );
    });

    it('should get status of all registered channels', async () => {
      const allStatuses = await channelManager.getAllChannelStatuses();
      
      expect(allStatuses).toHaveProperty('web');
      expect(allStatuses).toHaveProperty('mobile');
      expect(allStatuses).toHaveProperty('whatsapp');
      expect(allStatuses).toHaveProperty('voice');
      
      // Each channel should have adapter info and health status
      Object.values(allStatuses).forEach((status: unknown) => {
        if (typeof status === 'object' && status !== null) {
          expect(status).toHaveProperty('adapter');
          expect(status).toHaveProperty('healthy');
          expect(status.healthy).toBe(true);
        }
      });
    });
  });

  describe('Context Switching and Session Continuity', () => {
    it('should maintain session context across channel switches', async () => {
      const initialContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_789',
        userAgent: 'Desktop Browser',
        metadata: { source: 'website', campaign: 'summer_sale' }
      };

      const sessionId = await channelManager.createOrResumeSession(initialContext);
      
      // Add some session data
      store.updateSession(sessionId, { 
        sessionData: { 
          preferences: { language: 'en' }, 
          cart: ['product_1', 'product_2'] 
        }
      });

      // Switch channels
      await channelManager.switchChannel(sessionId, 'mobile', 'mobile_456');
      
      // Switch again to WhatsApp
      await channelManager.switchChannel(sessionId, 'whatsapp', 'whatsapp_789');

      // Verify session continuity
      const finalSession = store.getSession(sessionId);
      expect(finalSession).not.toBeNull();
      expect(finalSession!.currentChannel).toBe('whatsapp');
      expect(finalSession!.channelContext.customerId).toBe(initialContext.customerId);
      expect(finalSession!.sessionData).toEqual({
        preferences: { language: 'en' },
        cart: ['product_1', 'product_2']
      });
      expect(finalSession!.channelContext.metadata).toEqual(initialContext.metadata);

      // Verify all channel switches were logged
      const events = store.getEventHistory(sessionId);
      const switchEvents = events.filter(e => e.type === 'channel_switch');
      expect(switchEvents).toHaveLength(2);
      expect(switchEvents[0].content).toContain('web to mobile');
      expect(switchEvents[1].content).toContain('mobile to whatsapp');
    });
  });
});