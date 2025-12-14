import { describe, it, expect, beforeEach } from 'vitest';
import { ConversationStore } from '../lib/db/ConversationStore';
import { ChannelContext } from '../lib/types';

describe('ConversationStore', () => {
  let store: ConversationStore;

  beforeEach(() => {
    store = new ConversationStore(':memory:'); // Use in-memory SQLite for tests
  });

  describe('Session Management', () => {
    it('should create a new session', () => {
      const channelContext: ChannelContext = {
        channelId: 'test_web_123',
        channelType: 'web',
        customerId: 'customer_456',
        userAgent: 'Mozilla/5.0 (Test Browser)',
        metadata: { source: 'test' }
      };

      const session = store.createSession(channelContext);

      expect(session.id).toBeDefined();
      expect(session.channelContext).toEqual(channelContext);
      expect(session.status).toBe('active');
      expect(session.currentChannel).toBe('web');
      expect(session.createdAt).toBeInstanceOf(Date);
      expect(session.updatedAt).toBeInstanceOf(Date);
    });

    it('should retrieve an existing session', () => {
      const channelContext: ChannelContext = {
        channelId: 'test_web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };

      const createdSession = store.createSession(channelContext);
      const retrievedSession = store.getSession(createdSession.id);

      expect(retrievedSession).not.toBeNull();
      expect(retrievedSession!.id).toBe(createdSession.id);
      expect(retrievedSession!.channelContext).toEqual(channelContext);
      expect(retrievedSession!.status).toBe('active');
    });

    it('should return null for non-existent session', () => {
      const nonExistentSession = store.getSession('non_existent_session');
      expect(nonExistentSession).toBeNull();
    });

    it('should update session status and data', () => {
      const channelContext: ChannelContext = {
        channelId: 'test_web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };

      const session = store.createSession(channelContext);
      
      const updatedSession = store.updateSession(session.id, {
        status: 'paused',
        sessionData: { userPreferences: { language: 'es' } }
      });

      expect(updatedSession).not.toBeNull();
      expect(updatedSession!.status).toBe('paused');
      expect(updatedSession!.sessionData).toEqual({ userPreferences: { language: 'es' } });
      expect(updatedSession!.updatedAt.getTime()).toBeGreaterThan(session.updatedAt.getTime());
    });

    it('should return null when updating non-existent session', () => {
      const updatedSession = store.updateSession('non_existent', { status: 'paused' });
      expect(updatedSession).toBeNull();
    });

    it('should get sessions by customer ID', () => {
      const customerId = 'customer_123';
      
      const session1 = store.createSession({
        channelId: 'web_1',
        channelType: 'web',
        customerId,
        userAgent: 'Browser 1'
      });

      const session2 = store.createSession({
        channelId: 'mobile_1',
        channelType: 'mobile',
        customerId,
        userAgent: 'Mobile Device'
      });

      const sessions = store.getSessionsByCustomer(customerId);
      
      expect(sessions).toHaveLength(2);
      expect(sessions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: session1.id }),
          expect.objectContaining({ id: session2.id })
        ])
      );
    });
  });

  describe('Event Logging', () => {
    it('should log conversation events', () => {
      const channelContext: ChannelContext = {
        channelId: 'test_web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };

      const session = store.createSession(channelContext);

      const event = store.logEvent({
        sessionId: session.id,
        timestamp: new Date(),
        type: 'user_input',
        channelType: 'web',
        content: 'Hello, I need help',
        metadata: { userId: 'customer_456' }
      });

      expect(event.id).toBeDefined();
      expect(event.sessionId).toBe(session.id);
      expect(event.type).toBe('user_input');
      expect(event.content).toBe('Hello, I need help');
      expect(event.timestamp).toBeInstanceOf(Date);
    });

    it('should retrieve event history in chronological order', () => {
      const channelContext: ChannelContext = {
        channelId: 'test_web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };

      const session = store.createSession(channelContext);

      // Log events with different timestamps
      const events = [
        {
          sessionId: session.id,
          timestamp: new Date('2024-01-01T10:00:00Z'),
          type: 'user_input' as const,
          channelType: 'web' as const,
          content: 'First message'
        },
        {
          sessionId: session.id,
          timestamp: new Date('2024-01-01T10:01:00Z'),
          type: 'agent_response' as const,
          channelType: 'web' as const,
          content: 'How can I help?'
        },
        {
          sessionId: session.id,
          timestamp: new Date('2024-01-01T10:02:00Z'),
          type: 'user_input' as const,
          channelType: 'web' as const,
          content: 'I need pricing info'
        }
      ];

      events.forEach(event => store.logEvent(event));

      const retrievedEvents = store.getEventHistory(session.id);

      expect(retrievedEvents).toHaveLength(3);
      expect(retrievedEvents[0].content).toBe('First message');
      expect(retrievedEvents[1].content).toBe('How can I help?');
      expect(retrievedEvents[2].content).toBe('I need pricing info');

      // Verify timestamps are in order
      for (let i = 1; i < retrievedEvents.length; i++) {
        expect(retrievedEvents[i].timestamp.getTime()).toBeGreaterThanOrEqual(
          retrievedEvents[i - 1].timestamp.getTime()
        );
      }
    });

    it('should respect limit parameter for event history', () => {
      const channelContext: ChannelContext = {
        channelId: 'test_web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };

      const session = store.createSession(channelContext);

      // Log 5 events
      for (let i = 0; i < 5; i++) {
        store.logEvent({
          sessionId: session.id,
          timestamp: new Date(Date.now() + i * 1000),
          type: 'user_input',
          channelType: 'web',
          content: `Message ${i + 1}`
        });
      }

      const limitedEvents = store.getEventHistory(session.id, 3);
      expect(limitedEvents).toHaveLength(3);
      expect(limitedEvents.map(e => e.content)).toEqual([
        'Message 1', 'Message 2', 'Message 3'
      ]);
    });
  });

  describe('Channel Switching', () => {
    it('should switch channel for existing session', () => {
      const channelContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };

      const session = store.createSession(channelContext);
      expect(session.currentChannel).toBe('web');

      const updatedSession = store.switchChannel(session.id, 'mobile');
      
      expect(updatedSession).not.toBeNull();
      expect(updatedSession!.currentChannel).toBe('mobile');
      expect(updatedSession!.channelContext.channelType).toBe('mobile');
    });

    it('should return null when switching channel for non-existent session', () => {
      const result = store.switchChannel('non_existent', 'mobile');
      expect(result).toBeNull();
    });
  });

  describe('Database Persistence', () => {
    it('should persist data across store instances using shared database file', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const testDbPath = path.join(process.cwd(), 'test_persistence.db');
      
      // Clean up any existing test database
      if (fs.existsSync(testDbPath)) {
        fs.unlinkSync(testDbPath);
      }

      const channelContext: ChannelContext = {
        channelId: 'persistent_test',
        channelType: 'web',
        customerId: 'customer_789'
      };

      // Create first store and session
      const store1 = new ConversationStore(testDbPath);
      const session1 = store1.createSession(channelContext);
      const sessionId = session1.id;

      store1.logEvent({
        sessionId,
        timestamp: new Date(),
        type: 'user_input',
        channelType: 'web',
        content: 'Test message'
      });

      store1.close();

      // Create new store instance with same database
      const store2 = new ConversationStore(testDbPath);
      
      const retrievedSession = store2.getSession(sessionId);
      expect(retrievedSession).not.toBeNull();
      expect(retrievedSession!.id).toBe(sessionId);

      const events = store2.getEventHistory(sessionId);
      expect(events).toHaveLength(1);
      expect(events[0].content).toBe('Test message');

      store2.close();

      // Clean up test database
      if (fs.existsSync(testDbPath)) {
        fs.unlinkSync(testDbPath);
      }
    });

    it('should handle metadata storage and retrieval', () => {
      const channelContext: ChannelContext = {
        channelId: 'metadata_test',
        channelType: 'web',
        customerId: 'customer_999',
        userAgent: 'Test Browser',
        metadata: {
          source: 'landing_page',
          campaign: 'summer_2024',
          customFields: { vip: true, preferredContact: 'email' }
        }
      };

      const session = store.createSession(channelContext);
      const retrievedSession = store.getSession(session.id);

      expect(retrievedSession).not.toBeNull();
      expect(retrievedSession!.channelContext.metadata).toEqual(channelContext.metadata);
      expect(retrievedSession!.channelContext.userAgent).toBe(channelContext.userAgent);
    });
  });
});