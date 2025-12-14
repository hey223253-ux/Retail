import { NextRequest, NextResponse } from 'next/server';
import { ConversationStore } from '@/lib/db/ConversationStore';
import { ChannelManager } from '@/lib/channels/ChannelManager';

// Global instances (in production, use a dependency injection container)
let store: ConversationStore | null = null;
let channelManager: ChannelManager | null = null;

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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { channelId, channelType, customerId, userAgent, metadata } = body;

    // Validate required fields
    if (!channelId || !channelType || !customerId) {
      return NextResponse.json(
        { 
          error: 'Missing required fields: channelId, channelType, customerId',
          code: 'MISSING_FIELDS'
        },
        { status: 400 }
      );
    }

    // Validate channel type
    const validChannelTypes = ['web', 'mobile', 'whatsapp', 'kiosk', 'voice'];
    if (!validChannelTypes.includes(channelType)) {
      return NextResponse.json(
        { 
          error: `Invalid channel type. Must be one of: ${validChannelTypes.join(', ')}`,
          code: 'INVALID_CHANNEL_TYPE'
        },
        { status: 400 }
      );
    }

    const channelManager = getChannelManager();
    
    // Create or resume session
    const sessionId = await channelManager.createOrResumeSession({
      channelId,
      channelType,
      customerId,
      userAgent,
      metadata
    });

    // Log session creation
    console.log(`[API] Session created/resumed: ${sessionId} for customer ${customerId} on ${channelType}`);

    return NextResponse.json({
      success: true,
      data: {
        sessionId,
        channelId,
        channelType,
        customerId,
        message: 'Session created or resumed successfully'
      }
    });

  } catch (error) {
    console.error('[API /conversations] Error:', error);
    
    return NextResponse.json(
      { 
        error: 'Failed to create or resume conversation session',
        details: error instanceof Error ? error.message : 'Unknown error',
        code: 'SESSION_CREATION_FAILED'
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get('customerId');

    if (!customerId) {
      return NextResponse.json(
        { error: 'Missing required parameter: customerId' },
        { status: 400 }
      );
    }

    const store = getStore();
    const sessions = store.getSessionsByCustomer(customerId);

    return NextResponse.json({
      success: true,
      data: {
        sessions,
        count: sessions.length
      }
    });

  } catch (error) {
    console.error('[API /conversations] Error:', error);
    
    return NextResponse.json(
      { 
        error: 'Failed to retrieve conversation sessions',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}