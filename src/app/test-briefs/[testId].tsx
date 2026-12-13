import { useLocalSearchParams } from 'expo-router';
import { TestBriefsScreen } from '@/screens/teacher/test-briefs-screen';

export default function TestBriefsRoute() {
  const { testId } = useLocalSearchParams<{ testId: string }>();
  return <TestBriefsScreen key={testId} testId={testId} />;
}
