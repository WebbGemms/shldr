import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  HelperText,
  IconButton,
  SegmentedButtons,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import { useRouter } from 'expo-router';
import type {
  AiBookingIntentArtifact,
  AiItineraryProposalArtifact,
  AiMessageArtifact,
  AiResearchArtifact,
  SendAiMessageInput,
} from '@shldr/shared';
import { useAiCopilot } from '@/hooks/use-ai-copilot';

interface AiCopilotViewProps {
  accountId?: string | null;
  tripId?: string | null;
}

const MODES = [
  { value: 'auto', label: 'Auto' },
  { value: 'research', label: 'Research' },
  { value: 'itinerary', label: 'Plan' },
  { value: 'book', label: 'Book' },
];

export function AiCopilotView({ accountId, tripId }: AiCopilotViewProps) {
  const theme = useTheme();
  const router = useRouter();
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<SendAiMessageInput['mode']>('auto');

  const {
    messages,
    statusText,
    isSending,
    error,
    sendMessage,
    applyProposal,
    openBookingHandoff,
    confirmBooking,
  } = useAiCopilot({ accountId, tripId });

  const handleSend = async () => {
    if (!input.trim() || isSending) return;
    const text = input;
    setInput('');
    await sendMessage(text, mode);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.modeBar}>
        <SegmentedButtons
          value={mode}
          onValueChange={(v) => setMode(v as SendAiMessageInput['mode'])}
          buttons={MODES}
        />
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.messages}>
        {messages.length === 0 && (
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Ask Gemini to research destinations, build a day-by-day itinerary, or prepare booking links.
          </Text>
        )}

        {messages.map((msg) => (
          <View
            key={msg.id}
            style={[
              styles.bubble,
              msg.role === 'user'
                ? { alignSelf: 'flex-end', backgroundColor: theme.colors.primary }
                : { alignSelf: 'stretch', backgroundColor: theme.colors.surfaceVariant },
            ]}
          >
            <Text
              variant="bodyMedium"
              style={{
                color: msg.role === 'user' ? theme.colors.onPrimary : theme.colors.onSurface,
              }}
            >
              {msg.content}
            </Text>

            {msg.role === 'assistant' &&
              msg.artifacts.map((artifact, idx) => (
                <MobileArtifactCard
                  key={`${msg.id}-art-${idx}`}
                  messageId={msg.id}
                  artifact={artifact}
                  appliedTripId={msg.appliedTripId}
                  hasActiveTrip={Boolean(tripId)}
                  onApply={applyProposal}
                  onOpenTrip={(id) => router.push(`/trips/${id}`)}
                  onOpenHandoff={openBookingHandoff}
                  onConfirmBooking={confirmBooking}
                />
              ))}
          </View>
        ))}

        {statusText ? (
          <View style={styles.statusRow}>
            <ActivityIndicator size="small" />
            <Text variant="bodySmall">{statusText}</Text>
          </View>
        ) : null}

        {error ? <HelperText type="error">{error}</HelperText> : null}
      </ScrollView>

      <View style={[styles.inputRow, { borderTopColor: theme.colors.outlineVariant }]}>
        <TextInput
          mode="outlined"
          placeholder="Ask Gemini about your trip..."
          value={input}
          onChangeText={setInput}
          style={styles.input}
          disabled={!accountId || isSending}
        />
        <IconButton
          icon="send"
          mode="contained"
          onPress={handleSend}
          disabled={!accountId || isSending || !input.trim()}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function MobileArtifactCard(props: {
  messageId: string;
  artifact: AiMessageArtifact;
  appliedTripId?: string | null;
  hasActiveTrip: boolean;
  onApply: (messageId: string, proposal: AiItineraryProposalArtifact) => Promise<{ tripId: string }>;
  onOpenTrip: (tripId: string) => void;
  onOpenHandoff: (intentId: string, fallbackUrl?: string) => Promise<void>;
  onConfirmBooking: (intentId: string, confirmationNumber?: string) => Promise<unknown>;
}) {
  const { artifact } = props;
  const [busy, setBusy] = useState(false);

  if (artifact.kind === 'research') {
    const res = artifact as AiResearchArtifact;
    return (
      <View style={styles.artifactStack}>
        {res.options.map((opt) => (
          <Card key={opt.id} mode="outlined">
            <Card.Content>
              <Text variant="titleSmall">{opt.title}</Text>
              <Text variant="bodySmall">{opt.description}</Text>
              {opt.estimatedPrice ? (
                <Text variant="labelSmall" style={styles.mt4}>
                  Est. {opt.estimatedPrice} {opt.currency ?? ''}
                </Text>
              ) : null}
            </Card.Content>
          </Card>
        ))}
      </View>
    );
  }

  if (artifact.kind === 'itinerary_proposal') {
    const prop = artifact as AiItineraryProposalArtifact;
    return (
      <Card mode="outlined" style={styles.mt8}>
        <Card.Content>
          <Text variant="titleSmall">{prop.title}</Text>
          <Text variant="bodySmall">
            {prop.startDate} → {prop.endDate} ({prop.reservations.length} items)
          </Text>
          <View style={styles.mt8}>
            {props.appliedTripId ? (
              <Button mode="outlined" onPress={() => props.onOpenTrip(props.appliedTripId!)}>
                View Trip
              </Button>
            ) : (
              <Button
                mode="contained"
                loading={busy}
                disabled={busy}
                onPress={async () => {
                  setBusy(true);
                  try {
                    await props.onApply(props.messageId, prop);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {props.hasActiveTrip ? 'Add to Current Trip' : 'Create Trip'}
              </Button>
            )}
          </View>
        </Card.Content>
      </Card>
    );
  }

  if (artifact.kind === 'booking_intent') {
    const intent = artifact as AiBookingIntentArtifact;
    return (
      <Card mode="outlined" style={styles.mt8}>
        <Card.Content>
          <View style={styles.rowBetween}>
            <Text variant="titleSmall">{intent.title}</Text>
            <Chip compact>{intent.provider}</Chip>
          </View>
          {intent.quotedPrice ? (
            <Text variant="bodySmall">
              Quoted: {intent.quotedPrice} {intent.currency ?? 'USD'}
            </Text>
          ) : null}
          <View style={[styles.rowGap, styles.mt8]}>
            <Button
              mode="contained"
              onPress={() =>
                intent.intentId
                  ? props.onOpenHandoff(intent.intentId, intent.deepLinkUrl)
                  : undefined
              }
              disabled={!intent.deepLinkUrl}
            >
              Book
            </Button>
            {intent.intentId && intent.status !== 'booked' ? (
              <Button
                mode="outlined"
                loading={busy}
                onPress={async () => {
                  setBusy(true);
                  try {
                    await props.onConfirmBooking(intent.intentId!);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Mark Booked
              </Button>
            ) : null}
          </View>
        </Card.Content>
      </Card>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  modeBar: { paddingHorizontal: 12, paddingVertical: 8 },
  messages: { padding: 12, gap: 12 },
  bubble: { padding: 12, borderRadius: 12, maxWidth: '92%' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  input: { flex: 1 },
  artifactStack: { marginTop: 8, gap: 8 },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', gap: 8 },
});
