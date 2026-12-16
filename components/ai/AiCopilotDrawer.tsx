'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CloseIcon from '@mui/icons-material/Close';
import SendIcon from '@mui/icons-material/Send';
import type { SendAiMessageInput } from '@/packages/shared/src/ai';
import { useAiCopilot } from '@/hooks/use-ai-copilot';
import { AiArtifactCards } from './AiArtifactCards';

interface AiCopilotDrawerProps {
  open: boolean;
  onClose: () => void;
  accountId?: string | null;
  tripId?: string | null;
}

const SUGGESTIONS = [
  'Research a 5-day spring trip to Tokyo with boutique hotels',
  'Build a day-by-day itinerary with flights and dining',
  'Find booking links for flights from JFK to LHR next month',
];

export function AiCopilotDrawer({
  open,
  onClose,
  accountId,
  tripId,
}: AiCopilotDrawerProps) {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<SendAiMessageInput['mode']>('auto');

  const {
    messages,
    streamingStatus,
    isSending,
    error,
    sendMessage,
    applyProposal,
    openBookingHandoff,
    confirmBooking,
    resetConversation,
  } = useAiCopilot({ accountId, tripId });

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isSending) return;
    const text = input;
    setInput('');
    await sendMessage(text, mode);
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{ sx: { width: { xs: '100%', sm: 440 }, display: 'flex', flexDirection: 'column' } }}
    >
      <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <AutoAwesomeIcon color="primary" />
          <Box>
            <Typography variant="subtitle1" fontWeight={700}>
              Shldr AI Copilot
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {tripId ? 'Trip-scoped Gemini agent' : 'Global travel planner'}
            </Typography>
          </Box>
        </Stack>
        <Stack direction="row" spacing={0.5} alignItems="center">
          {messages.length > 0 && (
            <Button size="small" onClick={resetConversation} disabled={isSending}>
              New Chat
            </Button>
          )}
          <IconButton onClick={onClose} size="small" aria-label="Close AI Copilot">
            <CloseIcon />
          </IconButton>
        </Stack>
      </Box>

      <Box sx={{ px: 2, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          fullWidth
          value={mode}
          onChange={(_, val) => val && setMode(val)}
        >
          <ToggleButton value="auto">Auto</ToggleButton>
          <ToggleButton value="research">Research</ToggleButton>
          <ToggleButton value="itinerary">Itinerary</ToggleButton>
          <ToggleButton value="book">Book</ToggleButton>
        </ToggleButtonGroup>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {!accountId && (
          <Alert severity="info">Select or create a travel account to use the AI Copilot.</Alert>
        )}
        {error && (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {error}
          </Alert>
        )}

        {messages.length === 0 && accountId && (
          <Stack spacing={1.5} sx={{ mt: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Ask Gemini to research destinations, draft day-by-day itineraries, or prepare booking links.
            </Typography>
            {SUGGESTIONS.map((s) => (
              <Chip
                key={s}
                label={s}
                onClick={() => sendMessage(s, mode)}
                variant="outlined"
                sx={{ height: 'auto', py: 0.75, '& .MuiChip-label': { whiteSpace: 'normal' } }}
              />
            ))}
          </Stack>
        )}

        <Stack spacing={2}>
          {messages.map((msg) => (
            <Box
              key={msg.id}
              sx={{
                alignSelf: msg.role === 'user' ? 'flex-end' : 'stretch',
                maxWidth: msg.role === 'user' ? '85%' : '100%',
                bgcolor: msg.role === 'user' ? 'primary.main' : 'action.hover',
                color: msg.role === 'user' ? 'primary.contrastText' : 'text.primary',
                px: 1.75,
                py: 1.25,
                borderRadius: 2.5,
              }}
            >
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                {msg.content || (isSending && msg.role === 'assistant' ? '...' : '')}
              </Typography>
              {msg.role === 'assistant' && (
                <AiArtifactCards
                  messageId={msg.id}
                  artifacts={msg.artifacts}
                  appliedTripId={msg.appliedTripId}
                  hasActiveTrip={Boolean(tripId)}
                  onApplyProposal={applyProposal}
                  onOpenHandoff={openBookingHandoff}
                  onConfirmBooking={confirmBooking}
                />
              )}
            </Box>
          ))}
        </Stack>

        {streamingStatus && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.5 }}>
            <CircularProgress size={14} />
            <Typography variant="caption" color="text.secondary">
              {streamingStatus}
            </Typography>
          </Stack>
        )}
      </Box>

      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', gap: 1 }}
      >
        <TextField
          fullWidth
          size="small"
          placeholder="Ask about destinations, itineraries, or bookings..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!accountId || isSending}
        />
        <IconButton
          type="submit"
          color="primary"
          disabled={!accountId || isSending || !input.trim()}
          aria-label="Send message"
        >
          <SendIcon />
        </IconButton>
      </Box>
    </Drawer>
  );
}
