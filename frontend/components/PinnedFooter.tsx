import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useThemedStyles, type Theme } from '../app/contexts/ThemeContext';
import { useBottomSafeInset } from '../app/hooks/useBottomSafeInset';

/**
 * The bar pinned under a screen's content that holds its main action. It clears the home
 * indicator / Android navigation bar on stack screens; inside a tab the tab bar already does.
 */
export function PinnedFooter({ children }: { children: ReactNode }): React.JSX.Element {
  const styles = useThemedStyles(makeStyles);
  const bottomInset = useBottomSafeInset();
  return <View style={[styles.footer, { paddingBottom: Spacing.medium + bottomInset }]}>{children}</View>;
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    footer: {
      paddingHorizontal: Spacing.medium,
      paddingTop: Spacing.small + Spacing.xs,
      backgroundColor: colors.bg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.separator,
      gap: Spacing.xs,
    },
  });
