import { NextRequest, NextResponse } from 'next/server';
import { ConversationStore } from '@/lib/db/ConversationStore';
import { ChannelManager } from '@/lib/channels/ChannelManager';
import { SalesAgent } from '@/lib/agents/SalesAgent';

// Global instances
let store: ConversationStore | null = null;
let channelManager: ChannelManager | null = null;
let salesAgent: SalesAgent | null = null;

function getStore(): ConversationStore {
  if (!store) {
    store = new ConversationStore();
  }
  return store;
}

function getChannelManager(): ChannelManager {
  if (!channelManager) {
    channelManager = new ChannelManager(getStore());
  }
  return channelManager;
}

function getSalesAgent(): SalesAgent {
  if (!salesAgent) {
    salesAgent = new SalesAgent(getStore(), getChannelManager(), {
      enableLogging: true
    });
  }
  return salesAgent;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params;
    const body = await request.json();
    const { message } = body;

    // Validate required fields
    if (!message) {
      return NextResponse.json(
        { 
          error: 'Missing required field: message',
          code: 'MISSING_MESSAGE'
        },
        { status: 400 }
      );
    }

    // Verify session exists
    const store = getStore();
    const session = store.getSession(sessionId);
    if (!session) {
      return NextResponse.json(
        { 
          error: 'Session not found',
          code: 'SESSION_NOT_FOUND'
        },
        { status: 404 }
      );
    }

    const channelManager = getChannelManager();
    const salesAgent = getSalesAgent();

    console.log(`[API /events] Processing message for session ${sessionId}`);

    // Process the user input through the sales agent
    const response = await salesAgent.processUserInput(
      sessionId,
      message,
      channelType || session.currentChannel
    );

    return NextResponse.json({
      success: true,
      data: {
        sessionId,
        processedMessage: message,
        response,
        timestamp: new Date().toISOString(),
        processingInfo: {
          queueStatus: salesAgent.getQueueStatus(),
          workers: salesAgent.getRegisteredWorkers()
        }
      }
    });

  } catch (error) {
    console.error(`[API /events] Error processing events for session ${params.sessionId}:`, error);
    
    return NextResponse.json(
      { 
        error: 'Failed to process conversation events',
        details: error instanceof Error ? error.message : 'Unknown error',
        code: 'EVENT_PROCESSING_FAILED'
      },
      { status: 500 }
    );
  }
}

// Handle other HTTP methods if needed
export async function GET(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params;
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '50');

    const store = getStore();
    
    // Verify session exists
    const session = store.getSession(sessionId);
    if (!session) {
      return NextResponse.json(
        { 
          error: 'Session not found',
          code: 'SESSION_NOT_FOUND'
        },
        { status: 404 }
      );
    }

    // Get event history
    const events = store.getEventHistory(sessionId, limit);

    return NextResponse.json({
      success: true,
      data: {
        sessionId,
        events,
        count: events.length,
        session: {
          id: session.id,
          status: session.status,
          currentChannel: session.currentChannel,
          createdAt: session.createdAt,
          updatedAt: session.updatedAt,
          channelContext: session.channelContext
        }
      }
    });

  } catch (error) {
    console.error(`[API /events] Error retrieving events for session ${params.sessionId}:`, error);
    
    return NextResponse.json(
      { 
        error: 'Failed to retrieve conversation events',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}