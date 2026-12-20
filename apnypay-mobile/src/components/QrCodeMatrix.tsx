import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Rect } from 'react-native-svg';
import { COLORS, RADIUS } from '../theme/tokens';

interface QrCodeMatrixProps {
  value: string;
  size?: number;
}

export const QrCodeMatrix: React.FC<QrCodeMatrixProps> = ({ value, size = 196 }) => {
  const { modules, count } = useMemo(() => {
    const qr = QRCode.create(value || 'apnypay://demo', { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const cells: { x: number; y: number }[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.modules.get(r, c)) {
          cells.push({ x: c, y: r });
        }
      }
    }
    return { modules: cells, count: n };
  }, [value]);

  const cellSize = size / count;

  return (
    <View style={styles.wrap}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} fill="#FFFFFF" />
        {modules.map((cell) => (
          <Rect
            key={`${cell.x}_${cell.y}`}
            x={cell.x * cellSize}
            y={cell.y * cellSize}
            width={cellSize + 0.2}
            height={cellSize + 0.2}
            fill={COLORS.primaryText}
          />
        ))}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignSelf: 'center',
  },
});
