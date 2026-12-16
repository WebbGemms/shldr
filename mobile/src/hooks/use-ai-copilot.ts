import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type {
  AiItineraryProposalArtifact,
  AiMessageArtifact,
  SendAiMessageInput,
} from '@shldr/shared';
import { apiClient } from '@/lib/api-client';

export interface MobileAiMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  agentName?: string | null;
  artifacts: AiMessageArtifact[];
  appliedAt?: string | null;
  appliedTripId?: string | null;
}

interface ConversationSnapshot {
  conversation: { id: string; title: string };
  messages: MobileAiMessage[];
  latestRun: {
    id: string;
    status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
    activeAgent: string;
    stepSummary?: string | null;
    error?: string | null;
  } | null;
}

export function useAiCopilot(params: { accountId?: string | null; tripId?: string | null }) {
  const { accountId, tripId } = params;
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MobileAiMessage[]>([]);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimer.current) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const ensureConversation = useCallback(async () => {
    if (conversationId) return conversationId;
    if (!accountId) throw new Error('Select an account first');

    const created = await apiClient.post<{ id: string }>('/api/ai/conversations', {
      accountId,
      tripId: tripId ?? undefined,
    });
    setConversationId(created.id);
    return created.id;
  }, [accountId, conversationId, tripId]);

  const refreshMessages = useCallback(async (convId: string) => {
    const snap = await apiClient.get<ConversationSnapshot>(
      `/api/ai/conversations/${convId}/messages`
    );
    setMessages(snap.messages);
    return snap;
  }, []);

  const sendMessage = useCallback(
    async (content: string, mode: SendAiMessageInput['mode'] = 'auto') => {
      const trimmed = content.trim();
      if (!trimmed || isSending) return;

      setError(null);
      setIsSending(true);
      setStatusText('Queued for Gemini agent...');

      try {
        const convId = await ensureConversation();
        setMessages((prev) => [
          ...prev,
          { id: `local-${Date.now()}`, role: 'user', content: trimmed, artifacts: [] },
        ]);

        await apiClient.post(`/api/ai/conversations/${convId}/messages`, {
          content: trimmed,
          mode,
          background: true,
        });

        stopPolling();
        pollTimer.current = setInterval(async () => {
          try {
            const snap = await refreshMessages(convId);
            const run = snap.latestRun;
            if (!run) return;

            setStatusText(run.stepSummary || `Running ${run.activeAgent} agent...`);
            if (run.status === 'completed' || run.status === 'failed' || run.status === 'cancelled') {
              stopPolling();
              setIsSending(false);
              setStatusText(null);
              if (run.status === 'failed' && run.error) {
                setError(run.error);
              }
            }
          } catch {
            // Keep polling on transient network errors
          }
        }, 1500);
      } catch (err) {
        stopPolling();
        setIsSending(false);
        setStatusText(null);
        setError(err instanceof Error ? err.message : 'Failed to send message');
      }
    },
    [ensureConversation, isSending, refreshMessages, stopPolling]
  );

  const applyProposal = useCallback(
    async (messageId: string, proposal?: AiItineraryProposalArtifact) => {
      const res = await apiClient.post<{ tripId: string }>(
        `/api/ai/proposals/${messageId}/apply`,
        {
          targetTripId: tripId ?? undefined,
          proposal,
        }
      );
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, appliedAt: new Date().toISOString(), appliedTripId: res.tripId }
            : m
        )
      );
      await queryClient.invalidateQueries({ queryKey: ['trips'] });
      await queryClient.invalidateQueries({ queryKey: ['reservations', res.tripId] });
      return res;
    },
    [queryClient, tripId]
  );

  const openBookingHandoff = useCallback(async (intentId: string, fallbackUrl?: string) => {
    try {
      const res = await apiClient.post<{ deepLinkUrl?: string }>(
        `/api/ai/bookings/${intentId}/handoff`,
        {}
      );
      const url = res.deepLinkUrl || fallbackUrl;
      if (url) await Linking.openURL(url);
    } catch {
      if (fallbackUrl) await Linking.openURL(fallbackUrl);
    }
  }, []);

  const confirmBooking = useCallback(
    async (intentId: string, confirmationNumber?: string) => {
      const res = await apiClient.post(`/api/ai/bookings/${intentId}/confirm`, {
        confirmationNumber,
        tripId: tripId ?? undefined,
        createReservation: Boolean(tripId),
      });
      if (tripId) {
        await queryClient.invalidateQueries({ queryKey: ['reservations', tripId] });
      }
      return res;
    },
    [queryClient, tripId]
  );

  return {
    messages,
    statusText,
    isSending,
    error,
    sendMessage,
    applyProposal,
    openBookingHandoff,
    confirmBooking,
  };
}
