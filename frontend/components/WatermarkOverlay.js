import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';

import { useAuth } from '../context/AuthContext';

const { width, height } = Dimensions.get('window');

/**
 * Водяной знак поверх всего контента.
 * Отображает имя пользователя для идентификации при скриншотах.
 */
const WatermarkOverlay = ({ opacity = 0.08, fontSize = 12 }) => {
  const { user } = useAuth();

  if (!user) return null;

  const userName = user.name || user.email?.split('@')[0] || 'Пользователь';
  const watermarkText = `${userName} • Pineapple Community`;

  const rows = Math.ceil(height / 60);
  const cols = Math.ceil(width / 180);

  const watermarks = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      watermarks.push(
        <Text
          key={`${row}-${col}`}
          style={[
            styles.watermark,
            {
              top: row * 60 - 20,
              left: col * 180,
              opacity,
              fontSize,
              transform: [{ rotate: '-25deg' }],
            },
          ]}
        >
          {watermarkText}
        </Text>,
      );
    }
  }

  return (
    <View style={styles.container} pointerEvents="none">
      {watermarks}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    overflow: 'hidden',
  },
  watermark: {
    position: 'absolute',
    color: '#000000',
    backgroundColor: 'transparent',
    fontSize: 12,
    fontWeight: '300',
    letterSpacing: 1,
  },
});

export default WatermarkOverlay;
