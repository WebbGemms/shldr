'use client';

import { useCallback, useState } from 'react';
import type {
  AiItineraryProposalArtifact,
  AiMessageArtifact,
  AiStreamEvent,
  SendAiMessageInput,
} from '@/packages/shared/src/ai';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  agentName?: string | null;
  artifacts: AiMessageArtifact[];
  appliedAt?: string | null;
  appliedTripId?: string | null;
}

export function useAiCopilot(params: { accountId?: string | null; tripId?: string | null }) {
  const { accountId, tripId } = params;
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [streamingStatus, setStreamingStatus] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ensureConversation = useCallback(async () => {
    if (conversationId) return conversationId;
    if (!accountId) throw new Error('Select an account first');

    const res = await fetch('/api/ai/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        tripId: tripId ?? undefined,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to start AI conversation');
    }

    const created = (await res.json()) as { id: string };
    setConversationId(created.id);
    return created.id;
  }, [accountId, conversationId, tripId]);

  const sendMessage = useCallback(
    async (content: string, mode: SendAiMessageInput['mode'] = 'auto') => {
      const trimmed = content.trim();
      if (!trimmed || isSending) return;

      setError(null);
      setIsSending(true);
      setStreamingStatus('Connecting to Gemini...');

      const tempUserId = `user-${Date.now()}`;
      const tempAssistantId = `assistant-${Date.now()}`;

      setMessages((prev) => [
        ...prev,
        { id: tempUserId, role: 'user', content: trimmed, artifacts: [] },
        { id: tempAssistantId, role: 'assistant', content: '', artifacts: [] },
      ]);

      try {
        const convId = await ensureConversation();
        const res = await fetch(`/api/ai/conversations/${convId}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: trimmed, mode, background: false }),
        });

        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'AI request failed');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const line = frame
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!line) continue;

            const event = JSON.parse(line.slice(6)) as AiStreamEvent;
            if (event.type === 'status') {
              setStreamingStatus(event.message);
            } else if (event.type === 'token') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...m, content: m.content + event.delta }
                    : m
                )
              );
            } else if (event.type === 'artifact') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...m, artifacts: [...m.artifacts, event.artifact] }
                    : m
                )
              );
            } else if (event.type === 'done') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId ? { ...m, id: event.messageId } : m
                )
              );
            } else if (event.type === 'error') {
              setError(event.error);
            }
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Something went wrong';
        setError(msg);
        setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
      } finally {
        setIsSending(false);
        setStreamingStatus(null);
      }
    },
    [ensureConversation, isSending]
  );

  const applyProposal = useCallback(
    async (messageId: string, proposal?: AiItineraryProposalArtifact) => {
      const res = await fetch(`/api/ai/proposals/${messageId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetTripId: tripId ?? undefined,
          proposal,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to apply itinerary');
      }
      const result = (await res.json()) as { tripId: string };
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, appliedAt: new Date().toISOString(), appliedTripId: result.tripId }
            : m
        )
      );
      return result;
    },
    [tripId]
  );

  const openBookingHandoff = useCallback(async (intentId: string, fallbackUrl?: string) => {
    const res = await fetch(`/api/ai/bookings/${intentId}/handoff`, {
      method: 'POST',
    });
    if (!res.ok) {
      if (fallbackUrl) window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const data = (await res.json()) as { deepLinkUrl?: string };
    const url = data.deepLinkUrl || fallbackUrl;
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }, []);

  const confirmBooking = useCallback(
    async (intentId: string, confirmationNumber?: string) => {
      const res = await fetch(`/api/ai/bookings/${intentId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmationNumber,
          tripId: tripId ?? undefined,
          createReservation: Boolean(tripId),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to confirm booking');
      }
      return res.json();
    },
    [tripId]
  );

  const resetConversation = useCallback(() => {
    setConversationId(null);
    setMessages([]);
    setError(null);
  }, []);

  return {
    conversationId,
    messages,
    streamingStatus,
    isSending,
    error,
    sendMessage,
    applyProposal,
    openBookingHandoff,
    confirmBooking,
    resetConversation,
  };
}
