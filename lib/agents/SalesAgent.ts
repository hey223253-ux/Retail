import { 
  ConversationStore 
} from '../db/ConversationStore';
import { 
  ChannelManager 
} from '../channels/ChannelManager';
import { 
  SalesAgentConfig, 
  WorkerRoute, 
  TaskQueueItem,
  ChannelType
} from '../types';

// Base interface for workers
export interface SalesWorker {
  id: string;
  name: string;
  description: string;
  capabilities: string[];
  handleRequest(sessionId: string, request: { intent: { intent: string; confidence: number; entities?: Record<string, unknown> }; userInput: string }): Promise<{ response: string; suggestedActions?: string[] }>;
  isHealthy(): Promise<boolean>;
}

// Rule-based intent classifier (placeholder for LLM integration)
class IntentClassifier {
  classifyIntent(userInput: string): { intent: string; confidence: number; entities?: Record<string, unknown> } {
    const input = userInput.toLowerCase().trim();
    
    // Simple rule-based classification
    const patterns = [
      { intent: 'price_inquiry', patterns: ['price', 'cost', 'how much', 'expensive', 'cheap'], confidence: 0.8 },
      { intent: 'product_info', patterns: ['product', 'specs', 'features', 'details', 'information'], confidence: 0.7 },
      { intent: 'purchase_intent', patterns: ['buy', 'purchase', 'order', 'checkout', 'buy now'], confidence: 0.9 },
      { intent: 'support_request', patterns: ['help', 'support', 'issue', 'problem', 'trouble'], confidence: 0.8 },
      { intent: 'availability', patterns: ['available', 'in stock', 'when', 'delivery', 'shipping'], confidence: 0.7 },
      { intent: 'comparison', patterns: ['compare', 'difference', 'vs', 'versus', 'better'], confidence: 0.6 }
    ];

    for (const pattern of patterns) {
      for (const keyword of pattern.patterns) {
        if (input.includes(keyword)) {
          return {
            intent: pattern.intent,
            confidence: pattern.confidence,
            entities: this.extractEntities(input)
          };
        }
      }
    }

    // Default fallback
    return {
      intent: 'general_inquiry',
      confidence: 0.3,
      entities: this.extractEntities(input)
    };
  }

  private extractEntities(input: string): Record<string, unknown> {
    const entities: Record<string, unknown> = {};
    
    // Extract currency amounts
    const moneyRegex = /\$?(\d+(?:\.\d{2})?)/g;
    const moneyMatches = input.match(moneyRegex);
    if (moneyMatches) {
      entities.amounts = moneyMatches.map(match => parseFloat(match.replace('$', '')));
    }

    // Extract product names (simple heuristic)
    const productKeywords = ['phone', 'laptop', 'computer', 'tablet', 'watch', 'headphones'];
    for (const keyword of productKeywords) {
      if (input.includes(keyword)) {
        const products = (entities.products as string[]) || [];
        products.push(keyword);
        entities.products = products;
      }
    }

    return entities;
  }
}

// Basic workers implementation
class PricingWorker implements SalesWorker {
  id = 'pricing_worker';
  name = 'Pricing Specialist';
  description = 'Handles pricing inquiries and product costs';
  capabilities = ['price_inquiry', 'comparison'];

  async handleRequest(sessionId: string, request: { intent: { intent: string; confidence: number; entities?: Record<string, unknown> }; userInput: string }): Promise<{ response: string; suggestedActions?: string[] }> {
    const { intent } = request;
    const entities = intent.entities;
    console.log(`[PricingWorker] Handling ${intent.intent} for session ${sessionId}`);

    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 500));

    if (intent.intent === 'price_inquiry') {
      if (entities?.products && Array.isArray(entities.products) && entities.products.length > 0) {
        return {
          response: `The ${entities.products[0]} starts at $199. Would you like more detailed pricing information?`,
          suggestedActions: ['View detailed pricing', 'Compare with similar products']
        };
      }
      return {
        response: 'I can help you with pricing information. Could you let me know which product you\'re interested in?',
        suggestedActions: ['Browse products', 'Get quote']
      };
    }

    if (intent.intent === 'comparison') {
      return {
        response: 'I can help you compare products. Which specific products would you like to compare?',
        suggestedActions: ['Select products to compare', 'View comparison table']
      };
    }

    return {
      response: 'I\'m here to help with pricing questions. What can I assist you with today?',
      suggestedActions: ['Browse products', 'Get quote']
    };
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }
}

class ProductWorker implements SalesWorker {
  id = 'product_worker';
  name = 'Product Expert';
  description = 'Provides detailed product information and specifications';
  capabilities = ['product_info', 'availability'];

  async handleRequest(sessionId: string, request: { intent: { intent: string; confidence: number; entities?: Record<string, unknown> }; userInput: string }): Promise<{ response: string; suggestedActions?: string[] }> {
    const { intent } = request;
    const entities = intent.entities;
    console.log(`[ProductWorker] Handling ${intent.intent} for session ${sessionId}`);

    await new Promise(resolve => setTimeout(resolve, 300));

    if (intent.intent === 'product_info') {
      return {
        response: 'I\'m here to help with product information. Which product interests you?',
        suggestedActions: ['Browse catalog', 'View specifications', 'Read reviews']
      };
    }

    if (intent.intent === 'availability') {
      return {
        response: 'Let me check availability for you. Most products are in stock and can be shipped within 2-3 business days.',
        suggestedActions: ['Check specific product availability', 'View shipping options']
      };
    }

    return {
      response: 'I can provide information about our products, specifications, and availability.',
      suggestedActions: ['Browse products', 'Search catalog']
    };
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }
}

class SupportWorker implements SalesWorker {
  id = 'support_worker';
  name = 'Support Specialist';
  description = 'Handles customer support and technical issues';
  capabilities = ['support_request', 'general_inquiry'];

  async handleRequest(sessionId: string, request: { intent: { intent: string; confidence: number; entities?: Record<string, unknown> }; userInput: string }): Promise<{ response: string; suggestedActions?: string[] }> {
    const { intent } = request;
    const entities = intent.entities;
    console.log(`[SupportWorker] Handling ${intent.intent} for session ${sessionId}`);

    await new Promise(resolve => setTimeout(resolve, 400));

    if (intent.intent === 'support_request') {
      return {
        response: 'I\'m here to help resolve your issue. Could you please describe the problem you\'re experiencing?',
        suggestedActions: ['View troubleshooting guide', 'Contact technical support', 'Open support ticket']
      };
    }

    return {
      response: 'How can I assist you today? I\'m here to help with any questions or concerns.',
      suggestedActions: ['Browse help articles', 'Contact support', 'View FAQ']
    };
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }
}

export class SalesAgent {
  private store: ConversationStore;
  private channelManager: ChannelManager;
  private config: SalesAgentConfig;
  private workers: Map<string, SalesWorker>;
  private taskQueue: TaskQueueItem[];
  private intentClassifier: IntentClassifier;
  private isProcessing: boolean = false;

  constructor(
    store: ConversationStore,
    channelManager: ChannelManager,
    config: Partial<SalesAgentConfig> = {}
  ) {
    this.store = store;
    this.channelManager = channelManager;
    this.config = {
      maxConcurrentTasks: 5,
      defaultWorkerId: 'support_worker',
      intentClassificationTimeout: 3000,
      responseGenerationTimeout: 5000,
      enableLogging: true,
      ...config
    };
    this.workers = new Map();
    this.taskQueue = [];
    this.intentClassifier = new IntentClassifier();

    // Register default workers
    this.registerWorker(new PricingWorker());
    this.registerWorker(new ProductWorker());
    this.registerWorker(new SupportWorker());
  }

  registerWorker(worker: SalesWorker): void {
    this.workers.set(worker.id, worker);
    console.log(`[SalesAgent] Registered worker: ${worker.name} (${worker.id})`);
  }

  async processUserInput(sessionId: string, userInput: string, channelType: string): Promise<string> {
    try {
      console.log(`[SalesAgent] Processing user input for session ${sessionId}: "${userInput}"`);

      // Log user input event
      this.store.logEvent({
        sessionId,
        timestamp: new Date(),
        type: 'user_input',
        channelType: channelType as ChannelType,
        content: userInput,
        metadata: { source: 'user' }
      });

      // Add task to queue
      const task: TaskQueueItem = {
        id: this.generateTaskId(),
        sessionId,
        type: 'intent_classification',
        payload: { userInput, channelType },
        priority: 1,
        createdAt: new Date(),
        status: 'pending',
        maxRetries: 3,
        retryCount: 0
      };

      this.taskQueue.push(task);
      
      // Process the task
      const response = await this.processTask(task);
      
      return response;
    } catch (error) {
      console.error('[SalesAgent] Error processing user input:', error);
      
      // Log system error
      this.store.logEvent({
        sessionId,
        timestamp: new Date(),
        type: 'system',
        channelType: channelType as ChannelType,
        content: 'An error occurred while processing your request',
        metadata: { error: error instanceof Error ? error.message : 'Unknown error' }
      });

      return this.getFallbackResponse();
    }
  }

  private async processTask(task: TaskQueueItem): Promise<string> {
    if (this.isProcessing && this.taskQueue.filter(t => t.status === 'processing').length >= this.config.maxConcurrentTasks) {
      // Queue is full, wait
      await new Promise(resolve => setTimeout(resolve, 1000));
      return this.processTask(task); // Retry
    }

    this.isProcessing = true;
    task.status = 'processing';

    try {
      if (task.type === 'intent_classification') {
        return await this.handleIntentClassification(task);
      } else if (task.type === 'worker_routing') {
        return await this.handleWorkerRouting(task);
      } else if (task.type === 'response_generation') {
        return await this.handleResponseGeneration(task);
      }

      throw new Error(`Unknown task type: ${task.type}`);
    } finally {
      task.status = 'completed';
      this.isProcessing = false;
    }
  }

  private async handleIntentClassification(task: TaskQueueItem): Promise<string> {
    const { userInput, channelType } = task.payload;
    
    // Classify intent
    const intentResult = this.intentClassifier.classifyIntent(userInput);
    
    // Route to appropriate worker
    const workerRoute = this.routeToWorker(intentResult.intent);
    
    // Log routing decision
    this.store.logEvent({
      sessionId: task.sessionId,
      timestamp: new Date(),
      type: 'system',
      channelType: channelType as ChannelType,
      content: `Intent classified as ${intentResult.intent} (confidence: ${intentResult.confidence})`,
      workerRouted: workerRoute.workerId,
      metadata: { intent: intentResult, workerRoute }
    });

    // Queue worker routing task
    const routingTask: TaskQueueItem = {
      id: this.generateTaskId(),
      sessionId: task.sessionId,
      type: 'worker_routing',
      payload: { 
        intent: intentResult, 
        workerRoute, 
        userInput, 
        channelType 
      },
      priority: 1,
      createdAt: new Date(),
      status: 'pending',
      maxRetries: 3,
      retryCount: 0
    };

    this.taskQueue.push(routingTask);
    
    // Process worker routing
    return await this.processTask(routingTask);
  }

  private async handleWorkerRouting(task: TaskQueueItem): Promise<string> {
    const { intent, workerRoute, userInput, channelType } = task.payload;
    
    const worker = this.workers.get(workerRoute.workerId) || this.workers.get(this.config.defaultWorkerId);
    if (!worker) {
      throw new Error(`Worker ${workerRoute.workerId} not found`);
    }

    console.log(`[SalesAgent] Routing to ${worker.name} for intent: ${intent.intent}`);

    try {
      const result = await Promise.race([
        worker.handleRequest(task.sessionId, { intent, userInput }),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Worker timeout')), this.config.responseGenerationTimeout)
        )
      ]);

      // Log agent response
      this.store.logEvent({
        sessionId: task.sessionId,
        timestamp: new Date(),
        type: 'agent_response',
        channelType: channelType as ChannelType,
        content: result.response,
        workerRouted: worker.id,
        metadata: { suggestedActions: result.suggestedActions }
      });

      // Deliver message through channel
      await this.channelManager.deliverMessage(task.sessionId, result.response);

      return result.response;
    } catch (error) {
      console.error(`[SalesAgent] Worker ${worker.id} failed:`, error);
      
      if (workerRoute.fallback) {
        throw error; // Give up if this was already the fallback
      }

      // Try fallback worker
      const fallbackWorker = this.workers.get(this.config.defaultWorkerId);
      if (fallbackWorker && fallbackWorker.id !== worker.id) {
        console.log(`[SalesAgent] Trying fallback worker ${fallbackWorker.name}`);
        
        const fallbackRoute: WorkerRoute = {
          workerId: fallbackWorker.id,
          confidence: 0.1,
          reason: 'Fallback after primary worker failure',
          fallback: true
        };

        const fallbackTask: TaskQueueItem = {
          id: this.generateTaskId(),
          sessionId: task.sessionId,
          type: 'worker_routing',
          payload: { 
            intent, 
            workerRoute: fallbackRoute, 
            userInput, 
            channelType 
          },
          priority: 1,
          createdAt: new Date(),
          status: 'pending',
          maxRetries: 3,
          retryCount: 0
        };

        this.taskQueue.push(fallbackTask);
        return await this.processTask(fallbackTask);
      }

      throw error;
    }
  }

  private routeToWorker(intent: string): WorkerRoute {
    // Simple routing based on worker capabilities
    for (const worker of this.workers.values()) {
      if (worker.capabilities.includes(intent)) {
        return {
          workerId: worker.id,
          confidence: 0.8,
          reason: `Worker ${worker.name} has capability for ${intent}`
        };
      }
    }

    // Default fallback
    return {
      workerId: this.config.defaultWorkerId,
      confidence: 0.3,
      reason: 'No specific worker found, using default'
    };
  }

  private async handleResponseGeneration(task: TaskQueueItem): Promise<string> {
    // This would handle response generation tasks
    // For now, return a simple response
    return 'I understand your request. How can I help you further?';
  }

  private getFallbackResponse(): string {
    return 'I apologize, but I\'m having trouble processing your request right now. Please try again or contact our support team for immediate assistance.';
  }

  getQueueStatus(): { pending: number; processing: number; completed: number } {
    const pending = this.taskQueue.filter(t => t.status === 'pending').length;
    const processing = this.taskQueue.filter(t => t.status === 'processing').length;
    const completed = this.taskQueue.filter(t => t.status === 'completed').length;
    
    return { pending, processing, completed };
  }

  getRegisteredWorkers(): Array<{ id: string; name: string; capabilities: string[] }> {
    return Array.from(this.workers.values()).map(worker => ({
      id: worker.id,
      name: worker.name,
      capabilities: worker.capabilities
    }));
  }

  private generateTaskId(): string {
    return `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}