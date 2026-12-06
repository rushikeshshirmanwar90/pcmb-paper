import React from 'react';
import { Stack } from 'expo-router';
import { LabProvider } from '@/features/ai-learning/state';

// Syllabus learning pages read the existing AI Learning study plan, so they sit under its provider.
export default function SyllabusLayout() {
  return <LabProvider><Stack screenOptions={{ headerShown: false }} /></LabProvider>;
}
