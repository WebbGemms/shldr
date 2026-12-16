import { useLocalSearchParams } from 'expo-router';
import { useAccounts } from '@/hooks/use-accounts';
import { AiCopilotView } from '@/components/ai/AiCopilotModal';

export default function CopilotScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  const { data: accounts } = useAccounts();
  const accountId = accounts?.[0]?.id ?? null;

  return <AiCopilotView accountId={accountId} tripId={tripId ?? null} />;
}
