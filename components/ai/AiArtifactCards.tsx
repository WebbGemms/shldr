'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import type {
  AiBookingIntentArtifact,
  AiItineraryProposalArtifact,
  AiMessageArtifact,
  AiResearchArtifact,
} from '@/packages/shared/src/ai';

interface AiArtifactCardsProps {
  messageId: string;
  artifacts: AiMessageArtifact[];
  appliedTripId?: string | null;
  hasActiveTrip: boolean;
  onApplyProposal: (
    messageId: string,
    proposal: AiItineraryProposalArtifact
  ) => Promise<{ tripId: string }>;
  onOpenHandoff: (intentId: string, fallbackUrl?: string) => Promise<void>;
  onConfirmBooking: (intentId: string, confirmationNumber?: string) => Promise<unknown>;
}

export function AiArtifactCards({
  messageId,
  artifacts,
  appliedTripId,
  hasActiveTrip,
  onApplyProposal,
  onOpenHandoff,
  onConfirmBooking,
}: AiArtifactCardsProps) {
  if (!artifacts || artifacts.length === 0) return null;

  return (
    <Stack spacing={1.5} sx={{ mt: 1.5 }}>
      {artifacts.map((artifact, idx) => {
        if (artifact.kind === 'research') {
          return <ResearchCard key={`res-${idx}`} artifact={artifact} />;
        }
        if (artifact.kind === 'itinerary_proposal') {
          return (
            <ItineraryProposalCard
              key={artifact.proposalId || `itin-${idx}`}
              messageId={messageId}
              artifact={artifact}
              appliedTripId={appliedTripId}
              hasActiveTrip={hasActiveTrip}
              onApply={onApplyProposal}
            />
          );
        }
        if (artifact.kind === 'booking_intent') {
          return (
            <BookingIntentCard
              key={artifact.intentId || `book-${idx}`}
              artifact={artifact}
              onOpenHandoff={onOpenHandoff}
              onConfirmBooking={onConfirmBooking}
            />
          );
        }
        return null;
      })}
    </Stack>
  );
}

function ResearchCard({ artifact }: { artifact: AiResearchArtifact }) {
  return (
    <Stack spacing={1}>
      {artifact.options.map((opt) => (
        <Card key={opt.id} variant="outlined" sx={{ borderRadius: 2 }}>
          <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
              <Typography variant="subtitle2" fontWeight={600}>
                {opt.title}
              </Typography>
              <Chip label={opt.category} size="small" variant="outlined" />
            </Stack>
            {opt.location && (
              <Typography variant="caption" color="text.secondary" display="block">
                {opt.location}
              </Typography>
            )}
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {opt.description}
            </Typography>
            {opt.estimatedPrice && (
              <Typography variant="caption" fontWeight={600} sx={{ mt: 0.5, display: 'block' }}>
                Est. {opt.estimatedPrice} {opt.currency ?? ''}
              </Typography>
            )}
          </CardContent>
        </Card>
      ))}
      {artifact.citations.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {artifact.citations.map((c, idx) => (
            <Chip
              key={`${c.url}-${idx}`}
              label={c.title}
              size="small"
              component="a"
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              clickable
              icon={<OpenInNewIcon fontSize="small" />}
            />
          ))}
        </Box>
      )}
    </Stack>
  );
}

function ItineraryProposalCard({
  messageId,
  artifact,
  appliedTripId,
  hasActiveTrip,
  onApply,
}: {
  messageId: string;
  artifact: AiItineraryProposalArtifact;
  appliedTripId?: string | null;
  hasActiveTrip: boolean;
  onApply: (
    messageId: string,
    proposal: AiItineraryProposalArtifact
  ) => Promise<{ tripId: string }>;
}) {
  const [applying, setApplying] = useState(false);
  const [localTripId, setLocalTripId] = useState<string | null>(appliedTripId ?? null);

  const handleApply = async () => {
    setApplying(true);
    try {
      const res = await onApply(messageId, artifact);
      setLocalTripId(res.tripId);
    } finally {
      setApplying(false);
    }
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography variant="subtitle2" fontWeight={700}>
            {artifact.title}
          </Typography>
          <Chip
            label={`${artifact.startDate} → ${artifact.endDate}`}
            size="small"
            color="primary"
            variant="outlined"
          />
        </Stack>
        {artifact.destinations.length > 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
            Stops: {artifact.destinations.map((d) => `${d.city}, ${d.country}`).join(' • ')}
          </Typography>
        )}
        <Divider sx={{ my: 1 }} />
        <Stack spacing={0.75}>
          {artifact.reservations.slice(0, 8).map((r, i) => (
            <Box key={`${r.title}-${i}`} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
              <Typography variant="body2" noWrap>
                <strong>[{r.type}]</strong> {r.title}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                {r.startDateTime.slice(0, 10)}
              </Typography>
            </Box>
          ))}
          {artifact.reservations.length > 8 && (
            <Typography variant="caption" color="text.secondary">
              +{artifact.reservations.length - 8} more items
            </Typography>
          )}
        </Stack>
        <Box sx={{ mt: 1.5 }}>
          {localTripId ? (
            <Button
              size="small"
              variant="outlined"
              color="success"
              startIcon={<CheckCircleOutlineIcon />}
              href={`/tripdetails/${localTripId}`}
            >
              Applied — View Trip
            </Button>
          ) : (
            <Button
              size="small"
              variant="contained"
              onClick={handleApply}
              disabled={applying}
            >
              {applying
                ? 'Applying...'
                : hasActiveTrip
                  ? 'Add to Current Trip'
                  : 'Create Trip from Itinerary'}
            </Button>
          )}
        </Box>
      </CardContent>
    </Card>
  );
}

function BookingIntentCard({
  artifact,
  onOpenHandoff,
  onConfirmBooking,
}: {
  artifact: AiBookingIntentArtifact;
  onOpenHandoff: (intentId: string, fallbackUrl?: string) => Promise<void>;
  onConfirmBooking: (intentId: string, confirmationNumber?: string) => Promise<unknown>;
}) {
  const [confirmation, setConfirmation] = useState('');
  const [booked, setBooked] = useState(artifact.status === 'booked');
  const [saving, setSaving] = useState(false);

  const handleOpen = async () => {
    if (artifact.intentId) {
      await onOpenHandoff(artifact.intentId, artifact.deepLinkUrl);
    } else if (artifact.deepLinkUrl) {
      window.open(artifact.deepLinkUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleConfirm = async () => {
    if (!artifact.intentId) return;
    setSaving(true);
    try {
      await onConfirmBooking(artifact.intentId, confirmation.trim() || undefined);
      setBooked(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
          <Typography variant="subtitle2" fontWeight={600}>
            {artifact.title}
          </Typography>
          <Chip label={artifact.provider} size="small" />
        </Stack>
        {artifact.quotedPrice && (
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.25 }}>
            Quoted: {artifact.quotedPrice} {artifact.currency ?? 'USD'}
          </Typography>
        )}
        <Stack direction="row" spacing={1} sx={{ mt: 1.25 }}>
          <Button
            size="small"
            variant="contained"
            endIcon={<OpenInNewIcon fontSize="small" />}
            onClick={handleOpen}
            disabled={!artifact.deepLinkUrl}
          >
            Book on {artifact.provider}
          </Button>
        </Stack>
        {artifact.intentId && !booked && (
          <Stack direction="row" spacing={1} sx={{ mt: 1 }} alignItems="center">
            <TextField
              size="small"
              placeholder="Confirmation # (optional)"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              sx={{ flex: 1 }}
            />
            <Button size="small" variant="outlined" onClick={handleConfirm} disabled={saving}>
              {saving ? 'Saving...' : 'Mark Booked'}
            </Button>
          </Stack>
        )}
        {booked && (
          <Chip
            icon={<CheckCircleOutlineIcon />}
            label="Booked & added to trip"
            color="success"
            size="small"
            sx={{ mt: 1 }}
          />
        )}
      </CardContent>
    </Card>
  );
}
