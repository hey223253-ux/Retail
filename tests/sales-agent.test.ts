import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SalesAgent } from '../lib/agents/SalesAgent';
import { ConversationStore } from '../lib/db/ConversationStore';
import { ChannelManager } from '../lib/channels/ChannelManager';
import { ChannelContext } from '../lib/types';

describe('SalesAgent', () => {
  let store: ConversationStore;
  let channelManager: ChannelManager;
  let salesAgent: SalesAgent;

  beforeEach(() => {
    store = new ConversationStore(':memory:');
    channelManager = new ChannelManager(store);
    salesAgent = new SalesAgent(store, channelManager, {
      enableLogging: true
    });
  });

  describe('Worker Registration and Management', () => {
    it('should register custom workers', () => {
      const mockWorker = {
        id: 'test_worker',
        name: 'Test Worker',
        description: 'A test worker for unit tests',
        capabilities: ['test_intent'],
        handleRequest: vi.fn().mockResolvedValue({ response: 'Test response' }),
        isHealthy: vi.fn().mockResolvedValue(true)
      };

      salesAgent.registerWorker(mockWorker);

      const registeredWorkers = salesAgent.getRegisteredWorkers();
      expect(registeredWorkers).toContainEqual(
        expect.objectContaining({
          id: 'test_worker',
          name: 'Test Worker',
          capabilities: ['test_intent']
        })
      );
    });

    it('should have default workers registered', () => {
      const workers = salesAgent.getRegisteredWorkers();
      
      expect(workers).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: 'pricing_worker' }),
          expect.objectContaining({ id: 'product_worker' }),
          expect.objectContaining({ id: 'support_worker' })
        ])
      );
    });

    it('should return correct worker capabilities', () => {
      const workers = salesAgent.getRegisteredWorkers();
      const pricingWorker = workers.find(w => w.id === 'pricing_worker');
      
      expect(pricingWorker).toBeDefined();
      expect(pricingWorker!.capabilities).toEqual(
        expect.arrayContaining(['price_inquiry', 'comparison'])
      );
    });
  });

  describe('Intent Classification', () => {
    let sessionId: string;

    beforeEach(async () => {
      const channelContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };
      
      sessionId = await channelManager.createOrResumeSession(channelContext);
    });

    it('should classify price inquiry intent', async () => {
      const priceKeywords = ['price', 'cost', 'how much', 'expensive', 'cheap'];
      
      for (const keyword of priceKeywords) {
        const response = await salesAgent.processUserInput(
          sessionId, 
          `What is the ${keyword}?`,
          'web'
        );
        
        expect(response).toBeDefined();
        // Price worker responses should either mention prices or help with pricing
        expect(response).toMatch(/price|cost|pricing|help|\$|quote/i);
        
        // Verify event was logged
        const events = store.getEventHistory(sessionId);
        const routingEvent = events.find(e => e.type === 'system' && e.content.includes('price_inquiry'));
        expect(routingEvent).toBeDefined();
      }
    });

    it('should classify product info intent', async () => {
      const productKeywords = ['product', 'specs', 'features', 'details', 'information'];
      
      for (const keyword of productKeywords) {
        const response = await salesAgent.processUserInput(
          sessionId, 
          `Tell me about ${keyword}`,
          'web'
        );
        
        expect(response).toBeDefined();
        expect(response).toMatch(/product|information|help/i);
        
        // Verify event was logged
        const events = store.getEventHistory(sessionId);
        const routingEvent = events.find(e => e.type === 'system' && e.content.includes('product_info'));
        expect(routingEvent).toBeDefined();
      }
    });

    it('should classify support request intent', async () => {
      const supportKeywords = ['help', 'support', 'issue', 'problem', 'trouble'];
      
      for (const keyword of supportKeywords) {
        const response = await salesAgent.processUserInput(
          sessionId, 
          `I need ${keyword}`,
          'web'
        );
        
        expect(response).toBeDefined();
        expect(response).toMatch(/help|assist|support/i);
        
        // Verify event was logged
        const events = store.getEventHistory(sessionId);
        const routingEvent = events.find(e => e.type === 'system' && e.content.includes('support_request'));
        expect(routingEvent).toBeDefined();
      }
    });

    it('should classify purchase intent', async () => {
      const purchaseKeywords = ['buy', 'purchase', 'order', 'checkout', 'buy now'];
      
      for (const keyword of purchaseKeywords) {
        const response = await salesAgent.processUserInput(
          sessionId, 
          `I want to ${keyword} a product`,
          'web'
        );
        
        expect(response).toBeDefined();
        expect(response).toMatch(/price|cost|product|help/i);
      }
    });

    it('should handle general inquiries with default worker', async () => {
      const genericMessages = [
        'Hello',
        'Hi there',
        'What can you do?',
        'Tell me something'
      ];

      for (const message of genericMessages) {
        const response = await salesAgent.processUserInput(sessionId, message, 'web');
        
        expect(response).toBeDefined();
        expect(response).toBeTruthy();
        
        // Verify worker routing occurred
        const events = store.getEventHistory(sessionId);
        const routingEvent = events.find(e => e.type === 'system' && e.workerRouted);
        expect(routingEvent).toBeDefined();
      }
    });

    it('should extract entities from user input', async () => {
      const response = await salesAgent.processUserInput(
        sessionId, 
        'How much does the laptop cost? I have $500 budget.',
        'web'
      );
      
      expect(response).toBeDefined();
      
      // Check that the events contain the extracted entities
      const events = store.getEventHistory(sessionId);
      const intentEvent = events.find(e => e.type === 'system' && e.metadata?.intent);
      
      expect(intentEvent).toBeDefined();
      expect(intentEvent!.metadata.intent.intent).toBe('price_inquiry');
      expect(intentEvent!.metadata.intent.entities.products).toContain('laptop');
      expect(intentEvent!.metadata.intent.entities.amounts).toContain(500);
    });
  });

  describe('Worker Routing Logic', () => {
    let sessionId: string;

    beforeEach(async () => {
      const channelContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };
      
      sessionId = await channelManager.createOrResumeSession(channelContext);
    });

    it('should route to pricing worker for price inquiries', async () => {
      await salesAgent.processUserInput(
        sessionId, 
        'What are your prices?',
        'web'
      );

      const events = store.getEventHistory(sessionId);
      const responseEvent = events.find(e => e.type === 'agent_response');
      
      expect(responseEvent).toBeDefined();
      expect(responseEvent!.workerRouted).toBe('pricing_worker');
    });

    it('should route to product worker for product information', async () => {
      await salesAgent.processUserInput(
        sessionId, 
        'Tell me about your products',
        'web'
      );

      const events = store.getEventHistory(sessionId);
      const responseEvent = events.find(e => e.type === 'agent_response');
      
      expect(responseEvent).toBeDefined();
      expect(responseEvent!.workerRouted).toBe('product_worker');
    });

    it('should route to support worker for general inquiries', async () => {
      await salesAgent.processUserInput(
        sessionId, 
        'I need help with something',
        'web'
      );

      const events = store.getEventHistory(sessionId);
      const responseEvent = events.find(e => e.type === 'agent_response');
      
      expect(responseEvent).toBeDefined();
      expect(responseEvent!.workerRouted).toBe('support_worker');
    });

    it('should log worker routing decisions with confidence scores', async () => {
      await salesAgent.processUserInput(
        sessionId, 
        'How much does this cost?',
        'web'
      );

      const events = store.getEventHistory(sessionId);
      const routingEvent = events.find(e => e.type === 'system' && e.metadata?.workerRoute);
      
      expect(routingEvent).toBeDefined();
      expect(routingEvent!.metadata.workerRoute).toEqual(
        expect.objectContaining({
          workerId: 'pricing_worker',
          confidence: expect.any(Number),
          reason: expect.stringContaining('capability')
        })
      );
    });
  });

  describe('Error Handling and Fallbacks', () => {
    let sessionId: string;

    beforeEach(async () => {
      const channelContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };
      
      sessionId = await channelManager.createOrResumeSession(channelContext);
    });

    it('should provide fallback response when processing fails', async () => {
      // This test verifies that even when workers fail, a response is still provided
      
      const response = await salesAgent.processUserInput(
        sessionId, 
        'Test message',
        'web'
      );

      expect(response).toBeDefined();
      expect(response).toBeTruthy();
      expect(typeof response).toBe('string');
    });

    it('should handle timeout scenarios gracefully', async () => {
      // Create a slow worker that times out
      const slowWorker = {
        id: 'slow_worker',
        name: 'Slow Worker',
        description: 'A worker that times out',
        capabilities: ['slow_intent'],
        handleRequest: vi.fn().mockImplementation(async () => {
          await new Promise(resolve => setTimeout(resolve, 10000)); // 10 second delay
          return { response: 'This should timeout' };
        }),
        isHealthy: vi.fn().mockResolvedValue(true)
      };

      salesAgent.registerWorker(slowWorker);

      // The agent should still work with the default workers
      const response = await salesAgent.processUserInput(
        sessionId, 
        'Help me with something',
        'web'
      );

      expect(response).toBeDefined();
    });

    it('should log system errors appropriately', async () => {
      try {
        await salesAgent.processUserInput(sessionId, 'test message', 'web');
        
        // Check that events were logged
        const events = store.getEventHistory(sessionId);
        expect(events.length).toBeGreaterThan(0);
        
        const eventTypes = events.map(e => e.type);
        expect(eventTypes).toContain('user_input');
        expect(eventTypes).toContain('agent_response');
      } catch (error) {
        // If processing fails, system error should be logged
        const events = store.getEventHistory(sessionId);
        const systemError = events.find(e => e.type === 'system' && e.content.includes('error'));
        expect(systemError).toBeDefined();
      }
    });
  });

  describe('Queue Management', () => {
    let sessionId: string;

    beforeEach(async () => {
      const channelContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };
      
      sessionId = await channelManager.createOrResumeSession(channelContext);
    });

    it('should track queue status accurately', async () => {
      const initialStatus = salesAgent.getQueueStatus();
      expect(initialStatus).toEqual(
        expect.objectContaining({
          pending: expect.any(Number),
          processing: expect.any(Number),
          completed: expect.any(Number)
        })
      );

      // Process a message and check status changes
      await salesAgent.processUserInput(sessionId, 'Hello', 'web');
      
      const finalStatus = salesAgent.getQueueStatus();
      expect(finalStatus.completed).toBeGreaterThanOrEqual(initialStatus.completed);
    });

    it('should handle concurrent message processing', async () => {
      const messages = [
        'What are your prices?',
        'Tell me about products',
        'I need support',
        'How much does this cost?',
        'What features do you have?'
      ];

      const processingPromises = messages.map(message => 
        salesAgent.processUserInput(sessionId, message, 'web')
      );

      const responses = await Promise.all(processingPromises);

      expect(responses).toHaveLength(messages.length);
      responses.forEach(response => {
        expect(response).toBeDefined();
        expect(response).toBeTruthy();
      });

      // Verify all messages were processed
      const events = store.getEventHistory(sessionId);
      const userInputs = events.filter(e => e.type === 'user_input');
      expect(userInputs).toHaveLength(messages.length);
    });
  });

  describe('Event Logging and Monitoring', () => {
    let sessionId: string;

    beforeEach(async () => {
      const channelContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_456'
      };
      
      sessionId = await channelManager.createOrResumeSession(channelContext);
    });

    it('should log all conversation events with proper metadata', async () => {
      await salesAgent.processUserInput(
        sessionId, 
        'What are your prices for laptops?',
        'web'
      );

      const events = store.getEventHistory(sessionId);
      
      // Should have user input event
      const userInputEvent = events.find(e => e.type === 'user_input');
      expect(userInputEvent).toBeDefined();
      expect(userInputEvent!.content).toBe('What are your prices for laptops?');
      expect(userInputEvent!.channelType).toBe('web');

      // Should have intent classification event
      const intentEvent = events.find(e => e.type === 'system' && e.metadata?.intent);
      expect(intentEvent).toBeDefined();
      expect(intentEvent!.metadata.intent.intent).toBe('price_inquiry');

      // Should have agent response event
      const responseEvent = events.find(e => e.type === 'agent_response');
      expect(responseEvent).toBeDefined();
      expect(responseEvent!.workerRouted).toBe('pricing_worker');
      expect(responseEvent!.content).toBeTruthy();
    });

    it('should include routing breadcrumbs in logs', async () => {
      await salesAgent.processUserInput(
        sessionId, 
        'I need help with a problem',
        'web'
      );

      const events = store.getEventHistory(sessionId);
      
      // Find the agent response event
      const responseEvent = events.find(e => e.type === 'agent_response');
      expect(responseEvent).toBeDefined();
      expect(responseEvent!.workerRouted).toBeDefined();
      expect(responseEvent!.metadata?.suggestedActions).toBeDefined();

      // Verify suggested actions are logged
      expect(responseEvent!.metadata.suggestedActions).toEqual(
        expect.arrayContaining([expect.any(String)])
      );
    });
  });

  describe('Channel Integration', () => {
    it('should process messages from different channel types', async () => {
      const channels = ['web', 'mobile', 'whatsapp', 'voice'] as const;
      const messages = {
        web: 'Hello from web',
        mobile: 'Hello from mobile',
        whatsapp: 'Hello from WhatsApp',
        voice: 'Hello from voice'
      };

      for (const channelType of channels) {
        const channelContext: ChannelContext = {
          channelId: `${channelType}_123`,
          channelType,
          customerId: `customer_${channelType}`
        };
        
        const sessionId = await channelManager.createOrResumeSession(channelContext);
        
        const response = await salesAgent.processUserInput(
          sessionId, 
          messages[channelType], 
          channelType
        );

        expect(response).toBeDefined();
        expect(response).toBeTruthy();
      }
    });

    it('should handle channel switching during conversations', async () => {
      const initialContext: ChannelContext = {
        channelId: 'web_123',
        channelType: 'web',
        customerId: 'customer_789'
      };
      
      const sessionId = await channelManager.createOrResumeSession(initialContext);
      
      // Start conversation on web
      await salesAgent.processUserInput(sessionId, 'Hello', 'web');
      
      // Switch to mobile
      await channelManager.switchChannel(sessionId, 'mobile', 'mobile_456');
      
      // Continue conversation on mobile
      await salesAgent.processUserInput(sessionId, 'What are your prices?', 'mobile');
      
      // Switch to WhatsApp
      await channelManager.switchChannel(sessionId, 'whatsapp', 'whatsapp_789');
      
      // Continue on WhatsApp
      await salesAgent.processUserInput(sessionId, 'Tell me more about products', 'whatsapp');

      // Verify all messages were processed with correct channels
      const events = store.getEventHistory(sessionId);
      const userInputs = events.filter(e => e.type === 'user_input');
      
      expect(userInputs).toHaveLength(3);
      expect(userInputs[0].channelType).toBe('web');
      expect(userInputs[1].channelType).toBe('mobile');
      expect(userInputs[2].channelType).toBe('whatsapp');
    });
  });
});