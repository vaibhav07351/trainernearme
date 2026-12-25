import React, { type Ref } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { palettes, Radii, Spacing } from '@/constants/theme';
import type { WorkoutShare } from '../app/utils/workoutShare';
import { AppText } from './AppText';

type Props = {
  share: WorkoutShare;
  dateLabel: string;
  /** The view that is turned into the picture. */
  ref?: Ref<View>;
};

/** Always the brand's navy and gold: this is a picture people post, not a themed screen. */
const C = palettes.dark;

/** One day's training as a picture for WhatsApp or Instagram. No name, weight or body data on it. */
export function WorkoutShareCard({ share, dateLabel, ref }: Props): React.JSX.Element {
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <AppText variant="caption" style={styles.muted} maxFontSizeMultiplier={1}>
        {dateLabel}
      </AppText>
      <AppText variant="title" style={styles.white} maxFontSizeMultiplier={1}>
        {share.records > 0 ? (share.records === 1 ? 'New record day' : `${share.records} new records`) : 'Workout done'}
      </AppText>

      {share.stats.length > 0 ? (
        <View style={styles.stats}>
          {share.stats.map((s) => (
            <View key={s.label} style={styles.stat}>
              <AppText variant="number" style={styles.gold} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>
                {s.value}
              </AppText>
              <AppText variant="caption" style={styles.muted} maxFontSizeMultiplier={1}>
                {s.label}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.rows}>
        {share.rows.map((r) => (
          <View key={r.key} style={styles.row}>
            {r.record ? <Ionicons name="trophy" size={16} color={C.accent} style={styles.trophy} /> : null}
            <AppText variant="label" style={[styles.white, styles.flex]} numberOfLines={1} maxFontSizeMultiplier={1}>
              {r.name}
            </AppText>
            <AppText variant="label" style={r.record ? styles.gold : styles.white} numberOfLines={1} maxFontSizeMultiplier={1}>
              {r.detail}
            </AppText>
          </View>
        ))}
        {share.more > 0 ? (
          <AppText variant="caption" style={[styles.muted, styles.more]} maxFontSizeMultiplier={1}>
            {`+${share.more} more`}
          </AppText>
        ) : null}
      </View>

      <View style={styles.brand}>
        <Image source={require('../assets/images/trainernearme-icon.png')} style={styles.logo} accessible={false} />
        <View style={styles.flex}>
          <AppText variant="label" style={styles.white} maxFontSizeMultiplier={1}>
            Trainer
            <AppText variant="label" style={styles.gold} maxFontSizeMultiplier={1}>
              NearMe
            </AppText>
          </AppText>
          <AppText variant="caption" style={styles.muted} maxFontSizeMultiplier={1}>
            Free workout log on Google Play
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    backgroundColor: palettes.light.tint,
    borderRadius: Radii.xl,
    padding: Spacing.large,
  },
  white: { color: C.onBrand },
  muted: { color: C.onBrandMuted },
  gold: { color: C.accent },
  flex: { flex: 1, minWidth: 0 },
  stats: { flexDirection: 'row', gap: Spacing.small, marginTop: Spacing.medium },
  stat: { flex: 1, minWidth: 0, backgroundColor: C.brandRaised, borderRadius: Radii.md, padding: Spacing.small + 4 },
  rows: { marginTop: Spacing.medium },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.small,
    paddingVertical: Spacing.small + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.16)',
  },
  trophy: { marginRight: -2 },
  more: { marginTop: Spacing.small },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.small + 4, marginTop: Spacing.large },
  logo: { width: 40, height: 40, borderRadius: Radii.sm },
});
