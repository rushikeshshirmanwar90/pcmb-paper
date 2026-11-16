import React from 'react';
import { Stack } from 'expo-router';
import { LabProvider } from '@/features/ai-learning/state';

export default function AILearningLayout() {
  return <LabProvider><Stack screenOptions={{ headerShown: false }} /></LabProvider>;
}
