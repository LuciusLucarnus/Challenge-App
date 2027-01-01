import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Sheet } from '@/components/ui';
import { useT } from '@/lib/store';
import { useColors } from '@/lib/theme';

export function ConfirmSheet({
  visible,
  title,
  body,
  confirmLabel,
  destructive,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const t = useT();
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22, marginBottom: 20 }}>
        {body}
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button
          label={t('cancel')}
          variant="secondary"
          onPress={onClose}
          style={{ flex: 1 }}
        />
        <Button
          label={confirmLabel}
          variant={destructive ? 'danger' : 'primary'}
          onPress={onConfirm}
          style={{ flex: 1 }}
        />
      </View>
    </Sheet>
  );
}
