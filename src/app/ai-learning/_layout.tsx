import React from 'react';
import { Stack } from 'expo-router';
import { LabProvider } from '@/features/ai-learning/state';
import { Copy } from '@/features/ai-learning/ui';

export default function AILearningLayout() {
  if (!__DEV__ || process.env.EXPO_PUBLIC_AI_LAB_ENABLED !== 'true') return <Copy>AI Learning is available only in the local development lab.</Copy>;
  return <LabProvider><Stack screenOptions={{ headerShown: false }} /></LabProvider>;
}
