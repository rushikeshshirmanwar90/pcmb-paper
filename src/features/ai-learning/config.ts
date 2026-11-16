import Constants from 'expo-constants';
import { readLocalBackend } from '@/lib/backend-url';

// A release bundle and the normal remote backend can never select demo data.
export const localLearningDemo = __DEV__ && !!readLocalBackend(Constants.expoConfig?.extra)
  && Constants.expoConfig?.extra?.aiLearningDemo === true;
