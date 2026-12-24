import { useLocalSearchParams } from 'expo-router';
import { BatchLeagueScreen } from '@/screens/shared/batch-league';

export default function Route() {
  const { batchId } = useLocalSearchParams<{ batchId: string }>();
  return <BatchLeagueScreen batchId={batchId} />;
}
