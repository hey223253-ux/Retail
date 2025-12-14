import { NextRequest, NextResponse } from 'next/server';
import { ConversationStore } from '@/lib/db/ConversationStore';
import { ChannelManager } from '@/lib/channels/ChannelManager';
import { SalesAgent } from '@/lib/agents/SalesAgent';
import { ChannelType } from '@/lib/types';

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

export async function GET(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params;

    const store = getStore();
    const salesAgent = getSalesAgent();
    const channelManager = getChannelManager();

    // Get session details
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

    // Get recent events (last 100)
    const events = store.getEventHistory(sessionId, 100);

    // Get agent status
    const agentStatus = {
      queueStatus: salesAgent.getQueueStatus(),
      registeredWorkers: salesAgent.getRegisteredWorkers()
    };

    // Get channel status
    const channelStatuses = await channelManager.getAllChannelStatuses();

    // Analyze session state
    const sessionAnalysis = {
      totalEvents: events.length,
      duration: new Date().getTime() - session.createdAt.getTime(),
      lastActivity: events.length > 0 ? events[events.length - 1].timestamp : session.createdAt,
      eventTypes: events.reduce((acc, event) => {
        acc[event.type] = (acc[event.type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      workerUsage: events
        .filter(e => e.workerRouted)
        .reduce((acc, event) => {
          const worker = event.workerRouted!;
          acc[worker] = (acc[worker] || 0) + 1;
          return acc;
        }, {} as Record<string, number>)
    };

    const response = {
      success: true,
      data: {
        sessionId,
        session,
        events,
        agentStatus,
        channelStatuses,
        analysis: sessionAnalysis,
        metadata: {
          timestamp: new Date().toISOString(),
          version: '1.0.0'
        }
      }
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error(`[API /conversations/${params.sessionId}] Error retrieving session state:`, error);
    
    return NextResponse.json(
      { 
        error: 'Failed to retrieve session state',
        details: error instanceof Error ? error.message : 'Unknown error',
        code: 'SESSION_STATE_RETRIEVAL_FAILED'
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params;
    const body = await request.json();
    const { action, data } = body;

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

    let updatedSession;

    switch (action) {
      case 'update_status':
        if (!data.status || !['active', 'paused', 'closed', 'error'].includes(data.status)) {
          return NextResponse.json(
            { error: 'Invalid status. Must be: active, paused, closed, or error' },
            { status: 400 }
          );
        }
        updatedSession = store.updateSession(sessionId, { status: data.status });
        break;

      case 'switch_channel':
        if (!data.channelType) {
          return NextResponse.json(
            { error: 'Missing required field: channelType' },
            { status: 400 }
          );
        }
        const channelManager = getChannelManager();
        const channelId = data.channelId || session.channelContext.channelId;
        const success = await channelManager.switchChannel(sessionId, data.channelType, channelId);
        if (!success) {
          return NextResponse.json(
            { error: 'Failed to switch channel' },
            { status: 500 }
          );
        }
        updatedSession = store.getSession(sessionId);
        break;

      case 'update_session_data':
        updatedSession = store.updateSession(sessionId, {
          sessionData: { ...session.sessionData, ...data.data }
        });
        break;

      default:
        return NextResponse.json(
          { 
            error: `Unknown action: ${action}`,
            code: 'INVALID_ACTION'
          },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: true,
      data: {
        sessionId,
        updatedSession,
        action,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error(`[API /conversations/${params.sessionId}] Error updating session:`, error);
    
    return NextResponse.json(
      { 
        error: 'Failed to update session',
        details: error instanceof Error ? error.message : 'Unknown error',
        code: 'SESSION_UPDATE_FAILED'
      },
      { status: 500 }
    );
  }
}

// Handle DELETE to close/cleanup session
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params;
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

    // Close the session
    store.updateSession(sessionId, { status: 'closed' });

    // Log the closure
    store.logEvent({
      sessionId,
      timestamp: new Date(),
      type: 'system',
      channelType: session.currentChannel as ChannelType,
      content: 'Session closed by user request',
      metadata: { action: 'session_closed' }
    });

    return NextResponse.json({
      success: true,
      data: {
        sessionId,
        status: 'closed',
        closedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error(`[API /conversations/${params.sessionId}] Error closing session:`, error);
    
    return NextResponse.json(
      { 
        error: 'Failed to close session',
        details: error instanceof Error ? error.message : 'Unknown error',
        code: 'SESSION_CLOSE_FAILED'
      },
      { status: 500 }
    );
  }
}