# Conversation Architecture

The Conversation Core is a multi-channel conversation backbone that provides a robust foundation for customer interactions across various channels (web, mobile, WhatsApp, kiosk, voice). This document outlines the architecture, data flow, and key components.

## Overview

The conversation core implements a clean separation of concerns with modular components that can be easily extended and maintained. It provides:

- **Multi-channel support** with context switching and session continuity
- **Durable session storage** with SQLite backend
- **Intelligent routing** with pluggable workers and intent classification
- **Event-driven architecture** with comprehensive logging and monitoring
- **API-first design** with RESTful endpoints for integration

## Architecture Components

### Core Components

```
┌─────────────────────────────────────────────────────────────┐
│                     Client Applications                      │
├─────────────────────────────────────────────────────────────┤
│                      Next.js API Layer                       │
│  ┌─────────────────┐  ┌─────────────────┐  ┌──────────────┐ │
│  │ POST /conversations │ POST /events │ GET /sessions │ │
│  │ (create/resume) │  │ (process)      │  │ (inspect)    │ │
│  └─────────────────┘  └─────────────────┘  └──────────────┘ │
├─────────────────────────────────────────────────────────────┤
│                    Conversation Orchestrator                  │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                   SalesAgent                             │ │
│  │  ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐ │ │
│  │  │ Intent       │ │ Worker       │ │ Task Queue       │ │ │
│  │  │ Classifier   │ │ Router       │ │ Manager          │ │ │
│  │  └──────────────┘ └──────────────┘ └──────────────────┘ │ │
│  └─────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────┤
│                     Channel Management                        │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                   ChannelManager                         │ │
│  │  ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐ │ │
│  │  │ Web Adapter  │ │ Mobile       │ │ WhatsApp         │ │ │
│  │  │              │ │ Adapter      │ │ Adapter          │ │ │
│  │  └──────────────┘ └──────────────┘ └──────────────────┘ │ │
│  └─────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────┤
│                    Persistent Storage                         │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                 ConversationStore                        │ │
│  │  ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐ │ │
│  │  │ Sessions     │ │ Events       │ │ Indexes &        │ │ │
│  │  │              │ │              │ │ Optimizations    │ │ │
│  │  └──────────────┘ └──────────────┘ └──────────────────┘ │ │
│  │         SQLite Database (better-sqlite3)                │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### Directory Structure

```
lib/
├── types/
│   └── index.ts           # Core TypeScript interfaces
├── db/
│   └── ConversationStore.ts  # SQLite-backed conversation store
├── channels/
│   └── ChannelManager.ts     # Multi-channel abstraction
├── agents/
│   └── SalesAgent.ts         # Main conversation orchestrator
└── workers/
    └── [worker files]        # Pluggable worker implementations

docs/
└── conversation-architecture.md  # This documentation

app/api/conversations/
├── route.ts                 # POST: create/resume, GET: list sessions
├── [sessionId]/
│   ├── route.ts            # GET: session state, PATCH: update, DELETE: close
│   └── events/
│       └── route.ts        # POST: process events, GET: event history
```

## Data Flow

### 1. Session Creation/Resumption Flow

```
Client Request → API Route → ChannelManager → ConversationStore → Response
     ↓                ↓              ↓                 ↓           ↓
  {channelId,    Validation &   Check existing   Create or    {sessionId,
   channelType,   routing       sessions for      retrieve     status}
   customerId}                   customer         session
```

**API Endpoint**: `POST /api/conversations`
```typescript
{
  "channelId": "web_user_123",
  "channelType": "web",
  "customerId": "customer_456",
  "userAgent": "Mozilla/5.0...",
  "metadata": { "source": "landing_page" }
}
```

### 2. Message Processing Flow

```
User Input → API Route → SalesAgent → Intent Classification → Worker Routing → Response
     ↓            ↓           ↓              ↓                    ↓           ↓
  {message,     Validate    Queue         Rule-based           Choose      Deliver
   sessionId}   session     task          classification       worker      via channel
```

**API Endpoint**: `POST /api/conversations/{sessionId}/events`
```typescript
{
  "message": "What are the prices for your laptops?",
  "channelType": "web"
}
```

### 3. Channel Switching Flow

```
Switch Request → API Route → ChannelManager → Update Store → Event Log → Response
     ↓               ↓             ↓              ↓            ↓         ↓
{newChannel,    Validate     Health check   Update        Log       {session,
 channelId}     session      adapter        session       switch    status}
```

**API Endpoint**: `PATCH /api/conversations/{sessionId}`
```typescript
{
  "action": "switch_channel",
  "channelType": "mobile",
  "channelId": "mobile_user_789"
}
```

## Component Details

### ConversationStore (SQLite Backend)

The `ConversationStore` provides durable storage for:

- **Sessions**: Complete session metadata, channel context, status
- **Events**: Full conversation transcript with routing breadcrumbs
- **Relationships**: Customer-to-sessions mapping for resumption

**Key Features**:
- ACID transactions for data consistency
- Indexed queries for performance
- JSON metadata storage for flexibility
- Automatic session resumption logic

### ChannelManager (Multi-Channel Abstraction)

The `ChannelManager` handles:

- **Adapter Registry**: Dynamic registration of channel adapters
- **Context Switching**: Seamless channel changes with state preservation
- **Message Delivery**: Unified interface across different channels
- **Health Monitoring**: Channel availability and status tracking

**Supported Channels**:
- **Web**: Browser-based chat with websockets support
- **Mobile**: Push notifications and SMS fallback
- **WhatsApp**: Business API integration
- **Voice**: Text-to-speech for audio interfaces
- **Kiosk**: Physical terminal interactions

### SalesAgent (Conversation Orchestrator)

The `SalesAgent` is the central orchestrator that:

- **Intent Classification**: Rule-based placeholder for LLM integration
- **Worker Routing**: Intelligent routing based on intent and capabilities
- **Task Queue Management**: Async processing with retry logic
- **Error Handling**: Graceful fallbacks and degraded service modes

**Workflow**:
1. Receive user input event
2. Classify intent using rule-based system
3. Route to appropriate worker based on capabilities
4. Process request with timeout handling
5. Log response with routing breadcrumbs
6. Deliver message through appropriate channel

### Workers (Pluggable Components)

Workers are specialized components that handle specific types of requests:

- **PricingWorker**: Handles pricing inquiries and product costs
- **ProductWorker**: Provides product information and specifications  
- **SupportWorker**: Manages customer support and technical issues

**Worker Interface**:
```typescript
interface SalesWorker {
  id: string;
  name: string;
  description: string;
  capabilities: string[];
  handleRequest(sessionId: string, request: any): Promise<any>;
  isHealthy(): Promise<boolean>;
}
```

## API Reference

### Create/Resume Session
```http
POST /api/conversations
Content-Type: application/json

{
  "channelId": "web_user_123",
  "channelType": "web",
  "customerId": "customer_456",
  "userAgent": "string",
  "metadata": {}
}

Response: 200 OK
{
  "success": true,
  "data": {
    "sessionId": "session_1234567890_abc123def",
    "channelId": "web_user_123",
    "channelType": "web",
    "customerId": "customer_456"
  }
}
```

### Process Conversation Event
```http
POST /api/conversations/{sessionId}/events
Content-Type: application/json

{
  "message": "What are your prices?",
  "userId": "customer_456",
  "channelType": "web",
  "metadata": {}
}

Response: 200 OK
{
  "success": true,
  "data": {
    "sessionId": "session_1234567890_abc123def",
    "response": "I can help you with pricing information...",
    "processingInfo": {
      "queueStatus": { "pending": 0, "processing": 1, "completed": 5 },
      "workers": [...]
    }
  }
}
```

### Get Session State
```http
GET /api/conversations/{sessionId}

Response: 200 OK
{
  "success": true,
  "data": {
    "sessionId": "session_1234567890_abc123def",
    "session": { /* session details */ },
    "events": [ /* event history */ ],
    "analysis": {
      "totalEvents": 15,
      "duration": 3600000,
      "workerUsage": { "pricing_worker": 3, "support_worker": 1 }
    }
  }
}
```

## Configuration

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
const salesAgent = new SalesAgent(store, channelManager, {
  maxConcurrentTasks: 5,
  defaultWorkerId: 'support_worker',
  intentClassificationTimeout: 3000,
  responseGenerationTimeout: 5000,
  enableLogging: true
});
```

## Monitoring & Logging

### Structured Logging

All components implement structured logging with correlation IDs:

```typescript
console.log('[SalesAgent] Processing user input for session ${sessionId}: "${userInput}"');
console.log('[ChannelManager] Successfully switched session ${sessionId} from ${oldChannel} to ${newChannel}');
console.log('[Worker:pricing] Handling price inquiry for session ${sessionId}');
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
- **Channel Metrics**: Message delivery success, channel health, switch frequency

## Testing Strategy

### Unit Tests
- ConversationStore database operations
- ChannelManager adapter registry and routing
- SalesAgent orchestrator logic and worker selection
- Individual worker implementations

### Integration Tests
- End-to-end conversation flows across channels
- Session resumption and continuity
- Channel switching with state preservation
- Error handling and fallback scenarios

### Performance Tests
- Concurrent session handling
- Database query performance under load
- Channel adapter throughput
- Memory usage and cleanup

## Security Considerations

### Data Protection
- **Encryption at Rest**: SQLite database encryption for sensitive data
- **PII Handling**: Customer identifiers and conversation content protection
- **Access Control**: API authentication and session validation

### Input Validation
- **Message Sanitization**: XSS and injection prevention
- **Channel Authentication**: Secure channel adapter integration
- **Rate Limiting**: Protection against abuse and spam

### Audit Trail
- **Immutable Events**: All conversation events logged with timestamps
- **Worker Breadcrumbs**: Complete routing trail for debugging
- **Security Logs**: Authentication and authorization events

## Future Enhancements

### Phase 2 Features
- **LLM Integration**: Replace rule-based classification with language models
- **Advanced Analytics**: Conversation sentiment analysis and insights
- **Multi-tenant Support**: Isolated conversations per organization
- **Real-time Metrics**: Live dashboards and monitoring

### Phase 3 Features
- **Voice Integration**: Speech-to-text and text-to-speech
- **Video Support**: Video calling and screen sharing
- **AI Training**: Learning from conversation outcomes
- **Advanced Routing**: Machine learning-based worker selection

## Deployment Considerations

### Scaling
- **Horizontal Scaling**: Multiple conversation instances with shared database
- **Database Sharding**: Customer-based sharding for large volumes
- **Caching Layer**: Redis for session and routing cache
- **Load Balancing**: Distribute API requests across instances

### High Availability
- **Database Replication**: Master-slave SQLite setup
- **Health Checks**: Continuous monitoring of all components
- **Circuit Breakers**: Automatic failover for failing channels/workers
- **Backup Strategy**: Regular database backups and recovery procedures

---

This architecture provides a robust, scalable foundation for multi-channel conversations with clear separation of concerns, comprehensive logging, and extensibility for future enhancements.