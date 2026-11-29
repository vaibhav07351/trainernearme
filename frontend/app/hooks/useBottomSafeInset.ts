import { useContext } from 'react';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Space to keep below pinned content (a footer button, a sheet) so it clears the phone's home
 * indicator or navigation bar. Inside a bottom tab the tab bar already sits above that area, so
 * the answer there is 0; on a stack screen it is the device's bottom inset.
 */
export function useBottomSafeInset(): number {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useContext(BottomTabBarHeightContext);
  return tabBarHeight === undefined ? insets.bottom : 0;
}
