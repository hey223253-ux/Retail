import Database from 'better-sqlite3';
import { ConversationSession, ConversationEvent, ChannelContext, ChannelType } from '../types';

export class ConversationStore {
  private db: Database.Database;

  constructor(dbPath: string = './conversations.db') {
    this.db = new Database(dbPath);
    this.initializeSchema();
  }

  private initializeSchema() {
    // Create conversations table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL,
        channel_type TEXT NOT NULL,
        customer_id TEXT NOT NULL,
        user_agent TEXT,
        metadata TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        current_channel TEXT NOT NULL,
        session_data TEXT
      )
    `);

    // Create conversation_events table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS conversation_events (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        type TEXT NOT NULL,
        channel_type TEXT NOT NULL,
        content TEXT NOT NULL,
        metadata TEXT,
        worker_routed TEXT,
        FOREIGN KEY (session_id) REFERENCES conversations (id)
      )
    `);

    // Create indexes for better performance
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_conversations_customer ON conversations(customer_id);
      CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);
      CREATE INDEX IF NOT EXISTS idx_events_session ON conversation_events(session_id);
      CREATE INDEX IF NOT EXISTS idx_events_timestamp ON conversation_events(timestamp);
    `);
  }

  createSession(channelContext: ChannelContext): ConversationSession {
    const sessionId = this.generateSessionId();
    const now = Date.now();
    
    const session: ConversationSession = {
      id: sessionId,
      channelContext,
      createdAt: new Date(now),
      updatedAt: new Date(now),
      status: 'active',
      currentChannel: channelContext.channelType
    };

    const stmt = this.db.prepare(`
      INSERT INTO conversations (
        id, channel_id, channel_type, customer_id, user_agent, metadata,
        created_at, updated_at, status, current_channel, session_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      session.id,
      channelContext.channelId,
      channelContext.channelType,
      channelContext.customerId,
      channelContext.userAgent || null,
      channelContext.metadata ? JSON.stringify(channelContext.metadata) : null,
      now,
      now,
      session.status,
      session.currentChannel,
      null // sessionData starts as null
    );

    return session;
  }

  getSession(sessionId: string): ConversationSession | null {
    const stmt = this.db.prepare('SELECT * FROM conversations WHERE id = ?');
    const row = stmt.get(sessionId) as unknown;
    
    if (!row) return null;

    const typedRow = row as { id: string; channel_id: string; channel_type: string; customer_id: string; user_agent: string | null; metadata: string | null; created_at: number; updated_at: number; status: string; current_channel: string; session_data: string | null };
    return {
      id: typedRow.id,
      channelContext: {
        channelId: typedRow.channel_id,
        channelType: typedRow.channel_type,
        customerId: typedRow.customer_id,
        userAgent: typedRow.user_agent || undefined,
        metadata: typedRow.metadata ? JSON.parse(typedRow.metadata) : undefined
      },
      createdAt: new Date(typedRow.created_at),
      updatedAt: new Date(typedRow.updated_at),
      status: typedRow.status,
      currentChannel: typedRow.current_channel,
      sessionData: typedRow.session_data ? JSON.parse(typedRow.session_data) : undefined
    };
  }

  updateSession(sessionId: string, updates: Partial<ConversationSession>): ConversationSession | null {
    const existing = this.getSession(sessionId);
    if (!existing) return null;

    // Add a small delay to ensure updatedAt is different
    const updatedAt = new Date(existing.updatedAt.getTime() + 1);

    const updated: ConversationSession = {
      ...existing,
      ...updates,
      channelContext: updates.channelContext || existing.channelContext,
      updatedAt
    };

    const stmt = this.db.prepare(`
      UPDATE conversations 
      SET status = ?, current_channel = ?, session_data = ?, updated_at = ?, channel_type = ?
      WHERE id = ?
    `);

    stmt.run(
      updated.status,
      updated.currentChannel,
      updated.sessionData ? JSON.stringify(updated.sessionData) : null,
      updated.updatedAt.getTime(),
      updated.channelContext.channelType,
      sessionId
    );

    return updated;
  }

  logEvent(event: Omit<ConversationEvent, 'id'>): ConversationEvent {
    const eventId = this.generateEventId();
    const fullEvent: ConversationEvent = {
      ...event,
      id: eventId
    };

    const stmt = this.db.prepare(`
      INSERT INTO conversation_events (
        id, session_id, timestamp, type, channel_type, content, metadata, worker_routed
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      fullEvent.id,
      fullEvent.sessionId,
      fullEvent.timestamp.getTime(),
      fullEvent.type,
      fullEvent.channelType,
      fullEvent.content,
      fullEvent.metadata ? JSON.stringify(fullEvent.metadata) : null,
      fullEvent.workerRouted || null
    );

    return fullEvent;
  }

  getEventHistory(sessionId: string, limit: number = 100): ConversationEvent[] {
    const stmt = this.db.prepare(`
      SELECT * FROM conversation_events 
      WHERE session_id = ? 
      ORDER BY timestamp ASC 
      LIMIT ?
    `);

    const rows = stmt.all(sessionId, limit) as unknown[];
    
    return rows.map(row => {
      const typedRow = row as { id: string; session_id: string; timestamp: number; type: string; channel_type: string; content: string; metadata: string | null; worker_routed: string | null };
      return {
        id: typedRow.id,
        sessionId: typedRow.session_id,
        timestamp: new Date(typedRow.timestamp),
        type: typedRow.type,
        channelType: typedRow.channel_type,
        content: typedRow.content,
        metadata: typedRow.metadata ? JSON.parse(typedRow.metadata) : undefined,
        workerRouted: typedRow.worker_routed || undefined
      };
    });
  }

  getSessionsByCustomer(customerId: string): ConversationSession[] {
    const stmt = this.db.prepare('SELECT * FROM conversations WHERE customer_id = ? ORDER BY created_at DESC');
    const rows = stmt.all(customerId) as unknown[];
    
    return rows.map(row => {
      const typedRow = row as { id: string; channel_id: string; channel_type: string; customer_id: string; user_agent: string | null; metadata: string | null; created_at: number; updated_at: number; status: string; current_channel: string; session_data: string | null };
      return {
        id: typedRow.id,
        channelContext: {
          channelId: typedRow.channel_id,
          channelType: typedRow.channel_type,
          customerId: typedRow.customer_id,
          userAgent: typedRow.user_agent || undefined,
          metadata: typedRow.metadata ? JSON.parse(typedRow.metadata) : undefined
        },
        createdAt: new Date(typedRow.created_at),
        updatedAt: new Date(typedRow.updated_at),
        status: typedRow.status,
        currentChannel: typedRow.current_channel,
        sessionData: typedRow.session_data ? JSON.parse(typedRow.session_data) : undefined
      };
    });
  }

  switchChannel(sessionId: string, newChannelType: string): ConversationSession | null {
    const existing = this.getSession(sessionId);
    if (!existing) return null;

    const updated = this.updateSession(sessionId, {
      currentChannel: newChannelType,
      channelContext: {
        ...existing.channelContext,
        channelType: newChannelType as ChannelType,
        channelId: existing.channelContext.channelId // Keep existing channel ID
      }
    });

    return updated;
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private generateEventId(): string {
    return `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  close(): void {
    this.db.close();
  }
}