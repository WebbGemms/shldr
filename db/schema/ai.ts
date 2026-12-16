import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  decimal,
  pgEnum,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { accounts } from './accounts';
import { trips } from './trips';
import { reservations, reservationTypeEnum } from './reservations';

export const aiMessageRoleEnum = pgEnum('ai_message_role', [
  'user',
  'assistant',
  'system',
  'tool',
]);

export const aiAgentRunStatusEnum = pgEnum('ai_agent_run_status', [
  'queued',
  'running',
  'completed',
  'failed',
  'cancelled',
]);

export const bookingIntentStatusEnum = pgEnum('booking_intent_status', [
  'proposed',
  'handoff_opened',
  'booked',
  'failed',
  'cancelled',
  'expired',
]);

export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull().default('New Travel Chat'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('ai_conversations_account_id_idx').on(t.accountId),
    index('ai_conversations_trip_id_idx').on(t.tripId),
    index('ai_conversations_user_id_idx').on(t.userId),
  ]
);

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => aiConversations.id, { onDelete: 'cascade' }),
    role: aiMessageRoleEnum('role').notNull(),
    content: text('content').notNull(),
    agentName: varchar('agent_name', { length: 64 }),
    artifacts: jsonb('artifacts').$type<unknown[]>().notNull().default([]),
    appliedAt: timestamp('applied_at'),
    appliedTripId: uuid('applied_trip_id').references(() => trips.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('ai_messages_conversation_id_idx').on(t.conversationId),
    index('ai_messages_created_at_idx').on(t.createdAt),
  ]
);

export const aiAgentRuns = pgTable(
  'ai_agent_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => aiConversations.id, { onDelete: 'cascade' }),
    messageId: uuid('message_id').references(() => aiMessages.id, { onDelete: 'set null' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: aiAgentRunStatusEnum('status').notNull().default('queued'),
    activeAgent: varchar('active_agent', { length: 64 }).notNull().default('orchestrator'),
    stepSummary: text('step_summary'),
    model: varchar('model', { length: 100 }),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    error: text('error'),
    startedAt: timestamp('started_at'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('ai_agent_runs_conversation_id_idx').on(t.conversationId),
    index('ai_agent_runs_account_id_idx').on(t.accountId),
    index('ai_agent_runs_status_idx').on(t.status),
  ]
);

export const bookingIntents = pgTable(
  'booking_intents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    reservationId: uuid('reservation_id').references(() => reservations.id, { onDelete: 'set null' }),
    conversationId: uuid('conversation_id').references(() => aiConversations.id, { onDelete: 'set null' }),
    messageId: uuid('message_id').references(() => aiMessages.id, { onDelete: 'set null' }),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    type: reservationTypeEnum('type').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    provider: varchar('provider', { length: 120 }).notNull(),
    deepLinkUrl: text('deep_link_url'),
    externalOfferId: varchar('external_offer_id', { length: 255 }),
    externalOrderId: varchar('external_order_id', { length: 255 }),
    confirmationNumber: varchar('confirmation_number', { length: 255 }),
    quotedPrice: decimal('quoted_price', { precision: 12, scale: 2 }),
    currency: varchar('currency', { length: 10 }),
    status: bookingIntentStatusEnum('status').notNull().default('proposed'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    expiresAt: timestamp('expires_at'),
    handoffOpenedAt: timestamp('handoff_opened_at'),
    bookedAt: timestamp('booked_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('booking_intents_account_id_idx').on(t.accountId),
    index('booking_intents_trip_id_idx').on(t.tripId),
    index('booking_intents_status_idx').on(t.status),
    index('booking_intents_conversation_id_idx').on(t.conversationId),
  ]
);
