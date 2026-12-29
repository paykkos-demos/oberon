export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.startsWith("#") ? hex.slice(1) : hex;
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

export function matchBlackPoint(
  data: Uint8Array,
  target: readonly [number, number, number],
): void {
  const black: [number, number, number] = [255, 255, 255];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < black[0]) black[0] = data[i];
    if (data[i + 1] < black[1]) black[1] = data[i + 1];
    if (data[i + 2] < black[2]) black[2] = data[i + 2];
  }

  const luts: Uint8Array[] = [];
  for (let c = 0; c < 3; c++) {
    const b = black[c];
    const t = target[c];
    const denom = 255 - b;
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      const out = denom === 0 ? t : t + ((v - b) * (255 - t)) / denom;
      lut[v] = out < 0 ? 0 : out > 255 ? 255 : Math.round(out);
    }
    luts.push(lut);
  }

  const [lutR, lutG, lutB] = luts;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lutR[data[i]];
    data[i + 1] = lutG[data[i + 1]];
    data[i + 2] = lutB[data[i + 2]];
  }
}
