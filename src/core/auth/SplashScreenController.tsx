import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { useSession } from './SessionProvider';

export function SplashScreenController() {
  const { isLoading } = useSession();

  useEffect(() => {
    if (!isLoading) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [isLoading]);

  return null;
}
