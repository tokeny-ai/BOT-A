import React, { useState } from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { ArrowRight, TrainFront } from 'lucide-react-native';
import type { CanvasBlock } from './Canvas';
import { makeStyles, useColors } from './theme';
import { Enter } from './Aurora';

export function Departures({
  block,
  indexHint,
  focus,
}: {
  block: CanvasBlock;
  indexHint?: number;
  focus?: string;
}) {
  const s = styles(),
    c = useColors();
  const items = block.items || [];
  const [picked, pick] = useState<number>();
  const match = indexHint ?? items.findIndex(i => i.name === focus);
  const active =
    picked ??
    (match >= 0
      ? match
      : Math.max(
          0,
          items.findIndex(i => i.available),
        ));
  const checked = block.checkedAt?.slice(11, 16);
  return (
    <View style={s.stack}>
      <View style={s.row}>
        <TrainFront size={16} color={c.accent} />
        <Text style={s.date}>
          {block.rideDate?.replace(/^\d{4}-/, '').replace('-', ' 月 ')} 日
        </Text>
        <Text style={s.source}>12306 · {checked} 查询</Text>
      </View>
      {items.map((item, i) => {
        const on = active === i;
        return (
          <Enter key={item.name + i} delay={50 * Math.min(i, 4)} lift={6}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={item.name + ' ' + item.time + ' ' + item.note}
              onPress={() => pick(i)}
              style={({ pressed }) => [
                s.ticket,
                on && s.selected,
                pressed && s.pressed,
              ]}
            >
              <View style={s.line}>
                <View style={s.station}>
                  <Text
                    adjustsFontSizeToFit
                    numberOfLines={1}
                    style={[s.time, on && s.ink]}
                  >
                    {item.time}
                  </Text>
                  <Text style={s.place}>{item.from}</Text>
                </View>
                <View style={s.junction}>
                  <Text style={[s.code, on && s.ink]}>{item.name}</Text>
                  <View style={s.ruleRow}>
                    <View style={s.rule} />
                    <ArrowRight color={c.accent} size={13} />
                  </View>
                  <Text style={s.duration}>{item.duration}</Text>
                </View>
                <View style={[s.station, s.right]}>
                  <View style={s.row}>
                    <Text
                      adjustsFontSizeToFit
                      numberOfLines={1}
                      style={[s.time, on && s.ink]}
                    >
                      {item.arrival}
                    </Text>
                    {!!item.days && <Text style={s.day}>+{item.days}</Text>}
                  </View>
                  <Text style={[s.place, s.end]}>{item.to}</Text>
                </View>
              </View>
              <View style={[s.seats, on && s.selectedSeats]}>
                <View style={[s.dot, item.available && s.supply]} />
                <Text style={s.status}>{item.status}</Text>
              </View>
            </Pressable>
          </Enter>
        );
      })}
      <Text style={s.foot}>
        {(block.total || 0) > items.length
          ? '列出 ' + items.length + ' / ' + block.total + ' 班。'
          : ''}
        {block.text}
      </Text>
    </View>
  );
}
const styles = makeStyles(c => ({
  stack: { gap: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  date: { fontSize: 14, fontWeight: '600', color: c.content.primary, flex: 1 },
  source: { color: c.content.muted, fontSize: 13 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  station: { flex: 1, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  end: { textAlign: 'right' },
  time: {
    color: c.content.primary,
    fontWeight: '600',
    fontSize: 23,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
    flexShrink: 1,
  },
  day: {
    fontSize: 11,
    color: c.accent,
    alignSelf: 'flex-start',
    marginLeft: -4,
  },
  ink: { color: c.accent },
  place: { fontSize: 13, color: c.content.muted, marginTop: 2 },
  junction: { alignItems: 'center', width: '29%' },
  code: {
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    fontSize: 13,
    color: c.content.primary,
  },
  ruleRow: {
    height: 11,
    flexDirection: 'row',
    alignItems: 'center',
    width: '88%',
  },
  rule: {
    height: 1,
    backgroundColor: c.border.strong,
    flex: 1,
    marginRight: -5,
  },
  duration: { fontSize: 11, color: c.content.muted },
  ticket: {
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.border.default,
    borderRadius: 19,
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 7,
  },
  selected: { borderColor: c.accent, backgroundColor: c.bg.paper },
  pressed: { opacity: 0.8 },
  seats: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  selectedSeats: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: c.border.default,
    paddingTop: 8,
  },
  dot: {
    height: 6,
    width: 6,
    borderRadius: 3,
    backgroundColor: c.border.strong,
  },
  supply: { backgroundColor: c.active },
  status: { color: c.content.muted, fontSize: 12, flexShrink: 1 },
  foot: { fontSize: 12, color: c.content.muted, lineHeight: 18 },
}));
