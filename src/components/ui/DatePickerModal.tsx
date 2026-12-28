import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';
import { todayKey } from '@/core/domain/time';

import { AppText } from './AppText';
import { IconButton } from './IconButton';

type DatePickerModalProps = {
  visible: boolean;
  selectedDate: string;
  onSelect: (dateKey: string) => void;
  onClose: () => void;
};

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function buildDayCells(monthKey: string): (string | null)[] {
  const [year, month] = monthKey.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dd = String(day).padStart(2, '0');
    const mm = String(month).padStart(2, '0');
    cells.push(`${year}-${mm}-${dd}`);
  }
  while (cells.length % 7 !== 0 || cells.length < 35) cells.push(null);
  return cells;
}

function shiftMonth(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function DatePickerModal({
  visible,
  selectedDate,
  onSelect,
  onClose,
}: DatePickerModalProps) {
  const { colors } = useAppTheme();
  const [monthKey, setMonthKey] = useState(selectedDate.slice(0, 7));
  const [year, month] = monthKey.split('-').map(Number);
  const today = todayKey();
  const cells = buildDayCells(monthKey);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <IconButton
              icon="chevron-back"
              accessibilityLabel="上一月"
              variant="surface"
              onPress={() => setMonthKey(shiftMonth(monthKey, -1))}
            />
            <AppText variant="subheading">
              {year} 年 {month} 月
            </AppText>
            <IconButton
              icon="chevron-forward"
              accessibilityLabel="下一月"
              variant="surface"
              onPress={() => setMonthKey(shiftMonth(monthKey, 1))}
            />
          </View>
          <View style={styles.weekdayRow}>
            {WEEKDAYS.map((weekday) => (
              <AppText key={weekday} variant="caption" tone="tertiary" style={styles.weekday}>
                {weekday}
              </AppText>
            ))}
          </View>
          <View style={styles.grid}>
            {cells.map((day, index) => {
              if (!day) {
                return <View key={`empty-${index}`} style={styles.dayCell} />;
              }
              const isSelected = day === selectedDate;
              const isToday = day === today;
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={`选择 ${day}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    onSelect(day);
                    onClose();
                  }}
                  style={styles.dayCell}>
                  <View
                    style={[
                      styles.dayCircle,
                      isSelected && { backgroundColor: colors.accent },
                      !isSelected && isToday && { borderColor: colors.accent, borderWidth: 1 },
                    ]}>
                    <AppText
                      variant="small"
                      tone={isSelected ? 'inverse' : 'primary'}>
                      {Number(day.slice(8, 10))}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onSelect(today);
                onClose();
              }}>
              <AppText variant="smallStrong" tone="accent">
                回到今天
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    alignItems: 'center',
    paddingTop: spacing.xs,
  },
});
