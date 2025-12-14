# Conversation Core - Multi-Channel Sales Platform

A robust, scalable conversation backbone that enables seamless multi-channel customer interactions across web, mobile, WhatsApp, voice, and kiosk platforms.

## 🎯 Features

- **Multi-Channel Support**: Unified conversation management across all customer touchpoints
- **Session Continuity**: Customers can switch channels without losing conversation context
- **Intelligent Routing**: Rule-based intent classification with pluggable workers
- **Durable Storage**: SQLite-backed persistence for sessions and full conversation history
- **API-First Design**: RESTful APIs for easy integration with any frontend
- **Comprehensive Testing**: Full test coverage with Vitest
- **Production Ready**: Structured logging, error handling, and monitoring hooks

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd conversation-core

# Install dependencies
npm install

# Run tests to verify everything works
npm run test:run
```

### Development

```bash
# Start development server
npm run dev

# Run tests with watch mode
npm test

# Run tests with coverage
npm run test:coverage

# Run tests with UI
npm run test:ui
```

## 📋 Usage Examples

### Create a Conversation Session

```bash
curl -X POST http://localhost:3000/api/conversations \
  -H "Content-Type: application/json" \
  -d '{
    "channelId": "web_user_123",
    "channelType": "web", 
    "customerId": "customer_456",
    "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)...",
    "metadata": {
      "source": "website",
      "campaign": "summer_sale"
    }
  }'
```

Response:
```json
{
  "success": true,
  "data": {
    "sessionId": "session_1703123456789_abc123def",
    "channelId": "web_user_123",
    "channelType": "web",
    "customerId": "customer_456"
  }
}
```

### Process User Input

```bash
curl -X POST http://localhost:3000/api/conversations/session_1703123456789_abc123def/events \
  -H "Content-Type: application/json" \
  -d '{
    "message": "What are your prices for laptops?",
    "channelType": "web"
  }'
```

Response:
```json
{
  "success": true,
  "data": {
    "sessionId": "session_1703123456789_abc123def",
    "response": "I can help you with pricing information. Could you let me know which product you\'re interested in?",
    "processingInfo": {
      "queueStatus": { "pending": 0, "processing": 1, "completed": 5 },
      "workers": [
        { "id": "pricing_worker", "name": "Pricing Specialist" },
        { "id": "product_worker", "name": "Product Expert" },
        { "id": "support_worker", "name": "Support Specialist" }
      ]
    }
  }
}
```

### Get Session State

```bash
curl http://localhost:3000/api/conversations/session_1703123456789_abc123def
```

Response:
```json
{
  "success": true,
  "data": {
    "sessionId": "session_1703123456789_abc123def",
    "session": {
      "id": "session_1703123456789_abc123def",
      "status": "active",
      "currentChannel": "web",
      "channelContext": {
        "channelId": "web_user_123",
        "channelType": "web",
        "customerId": "customer_456"
      }
    },
    "events": [
      {
        "id": "event_1703123456790_def456ghi",
        "sessionId": "session_1703123456789_abc123def",
        "type": "user_input",
        "channelType": "web",
        "content": "What are your prices for laptops?"
      },
      {
        "id": "event_1703123456791_jkl789mno",
        "sessionId": "session_1703123456789_abc123def",
        "type": "agent_response",
        "channelType": "web",
        "content": "I can help you with pricing information...",
        "workerRouted": "pricing_worker"
      }
    ],
    "analysis": {
      "totalEvents": 2,
      "duration": 3000,
      "workerUsage": { "pricing_worker": 1 }
    }
  }
}
```

### Switch Channels

```bash
curl -X PATCH http://localhost:3000/api/conversations/session_1703123456789_abc123def \
  -H "Content-Type: application/json" \
  -d '{
    "action": "switch_channel",
    "channelType": "mobile",
    "channelId": "mobile_user_789"
  }'
```

## 🏗️ Architecture

### Core Components

1. **ConversationStore**: SQLite-backed storage for sessions and events
2. **ChannelManager**: Multi-channel abstraction with adapter registry
3. **SalesAgent**: Central orchestrator with intent classification and worker routing
4. **Workers**: Specialized components for pricing, product info, and support

### Directory Structure

```
lib/
├── types/
│   └── index.ts           # Core TypeScript interfaces
├── db/
│   └── ConversationStore.ts  # SQLite-backed store
├── channels/
│   └── ChannelManager.ts     # Channel abstraction
└── agents/
    └── SalesAgent.ts         # Main orchestrator

app/api/conversations/
├── route.ts                 # Create/resume sessions
├── [sessionId]/
│   ├── route.ts            # Session state management
│   └── events/
│       └── route.ts        # Event processing

tests/
├── conversation-store.test.ts   # Store tests
├── channel-manager.test.ts      # Channel tests
└── sales-agent.test.ts         # Agent tests
```

## 🔧 Configuration

### Environment Variables

```bash
# Database Configuration
CONVERSATION_DB_PATH=./conversations.db

# Agent Configuration
MAX_CONCURRENT_TASKS=5
DEFAULT_WORKER_ID=support_worker
INTENT_CLASSIFICATION_TIMEOUT=3000
RESPONSE_GENERATION_TIMEOUT=5000
ENABLE_LOGGING=true

# Channel Configuration
WHATSAPP_API_TOKEN=your_token_here
VOICE_SERVICE_URL=https://api.voice-service.com
MOBILE_PUSH_KEY=your_push_key_here
```

### Agent Configuration

```typescript
import { SalesAgent } from './lib/agents/SalesAgent';
import { ConversationStore } from './lib/db/ConversationStore';
import { ChannelManager } from './lib/channels/ChannelManager';

const store = new ConversationStore();
const channelManager = new ChannelManager(store);

const agent = new SalesAgent(store, channelManager, {
  maxConcurrentTasks: 5,
  defaultWorkerId: 'support_worker',
  intentClassificationTimeout: 3000,
  responseGenerationTimeout: 5000,
  enableLogging: true
});
```

## 🧪 Testing

The project includes comprehensive test coverage:

```bash
# Run all tests
npm run test:run

# Run tests with coverage report
npm run test:coverage

# Run tests in watch mode
npm test

# Run tests with UI
npm run test:ui
```

### Test Coverage

- **ConversationStore**: Session management, event logging, database persistence
- **ChannelManager**: Channel switching, message delivery, adapter registry
- **SalesAgent**: Intent classification, worker routing, error handling

All tests pass with SQLite in-memory databases for fast, isolated testing.

## 📊 Monitoring & Logging

### Structured Logging

All components implement structured logging with correlation IDs:

```typescript
console.log('[SalesAgent] Processing user input for session ${sessionId}: "${userInput}"');
console.log('[ChannelManager] Successfully switched session ${sessionId} from ${oldChannel} to ${newChannel}');
```

### Event Types

- `user_input`: Raw user messages with metadata
- `agent_response`: Generated responses with routing breadcrumbs  
- `channel_switch`: Channel transitions with context preservation
- `system`: System events, errors, and status changes

### Metrics

Key metrics to monitor:

- **Session Metrics**: Active sessions, session duration, channel distribution
- **Processing Metrics**: Queue depth, processing latency, error rates
- **Worker Metrics**: Worker utilization, success/failure rates, capability usage

## 🔌 Adding Custom Workers

Create specialized workers for your business needs:

```typescript
import { SalesWorker } from './lib/agents/SalesAgent';

class CustomWorker implements SalesWorker {
  id = 'custom_worker';
  name = 'Custom Worker';
  description = 'Handles custom business logic';
  capabilities = ['custom_intent', 'specialized_task'];

  async handleRequest(sessionId: string, request: any): Promise<any> {
    // Your custom logic here
    return {
      response: 'Your custom response',
      suggestedActions: ['Action 1', 'Action 2']
    };
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }
}

// Register the worker
agent.registerWorker(new CustomWorker());
```

## 🔌 Adding Custom Channel Adapters

Extend to new channels:

```typescript
import { ChannelAdapter } from './lib/types';

class CustomChannelAdapter implements ChannelAdapter {
  channelType = 'custom' as const;

  async deliverMessage(sessionId: string, message: string): Promise<void> {
    // Implementation for your custom channel
  }

  async getChannelInfo(): Promise<Record<string, any>> {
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

// Register the adapter
channelManager.registerAdapter(new CustomChannelAdapter());
```

## 🚀 Production Deployment

### Database Setup

For production, use persistent SQLite databases or migrate to PostgreSQL:

```typescript
const store = new ConversationStore('/path/to/production.db');
```

### Health Checks

Monitor component health:

```typescript
const workers = agent.getRegisteredWorkers();
const channelStatuses = await channelManager.getAllChannelStatuses();
const queueStatus = agent.getQueueStatus();
```

### Scaling Considerations

- **Horizontal Scaling**: Run multiple instances with shared database
- **Database Replication**: Implement master-slave SQLite setup  
- **Caching Layer**: Add Redis for session and routing cache
- **Load Balancing**: Distribute API requests across instances

## 🔒 Security

### Data Protection
- **Encryption at Rest**: Consider database encryption for sensitive data
- **PII Handling**: Protect customer identifiers and conversation content
- **Input Validation**: All API endpoints validate inputs
- **Rate Limiting**: Protect against abuse and spam

### Audit Trail
- **Immutable Events**: All conversation events logged with timestamps
- **Worker Breadcrumbs**: Complete routing trail for debugging
- **Security Logs**: Authentication and authorization events

## 📚 API Reference

### Create/Resume Session
```http
POST /api/conversations
Content-Type: application/json

{
  "channelId": "string",
  "channelType": "web|mobile|whatsapp|kiosk|voice",
  "customerId": "string",
  "userAgent": "string",
  "metadata": {}
}
```

### Process Event
```http
POST /api/conversations/{sessionId}/events
Content-Type: application/json

{
  "message": "string",
  "userId": "string",
  "channelType": "web|mobile|whatsapp|kiosk|voice",
  "metadata": {}
}
```

### Get Session State
```http
GET /api/conversations/{sessionId}?limit=100
```

### Update Session
```http
PATCH /api/conversations/{sessionId}
Content-Type: application/json

{
  "action": "update_status|switch_channel|update_session_data",
  "data": {}
}
```

### Close Session
```http
DELETE /api/conversations/{sessionId}
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Make your changes and add tests
4. Run the test suite: `npm run test:run`
5. Commit your changes: `git commit -m 'Add amazing feature'`
6. Push to the branch: `git push origin feature/amazing-feature`
7. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For support and questions:

- Check the [documentation](./docs/conversation-architecture.md)
- Review the [test examples](./tests/)
- Open an issue on GitHub

---

Built with ❤️ for seamless multi-channel customer experiences.