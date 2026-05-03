import React from 'react';
import { Text, Alert } from 'react-native';

/**
 * Защищённый текст:
 * - без системного выделения / копирования (selectable={false});
 * - при долгом нажатии — предупреждение (полный запрет копирования на уровне ОС невозможен).
 */
const SecureText = ({ children, style, ...props }) => {
  const handleLongPress = () => {
    Alert.alert('Копирование запрещено', 'Текст защищён от копирования.', [{ text: 'OK' }]);
  };

  return (
    <Text style={style} onLongPress={handleLongPress} selectable={false} {...props}>
      {children}
    </Text>
  );
};

export default SecureText;
