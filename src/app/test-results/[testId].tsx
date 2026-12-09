import { useLocalSearchParams } from 'expo-router';
import { TestResultsScreen } from '@/screens/teacher/test-results-screen';

export default function TestResultsRoute() {
  const { testId } = useLocalSearchParams<{ testId: string }>();
  return <TestResultsScreen key={testId} testId={testId} />;
}
