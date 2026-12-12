// The moving average may include readings from just outside the selected range.
export function sessionChartScale(
  readings: number[],
  rolling: (number | null)[],
  digits: number,
  fit: boolean,
) {
  const plotted = [...readings, ...rolling.filter((v): v is number => v !== null)];
  const low = Math.min(...plotted);
  const high = Math.max(...plotted);
  const step = 10 ** -digits;
  if (fit && readings.length > 1) {
    // Leave enough room for five distinct tick labels even for a flat series.
    const margin = Math.max(2 * step, (high - low) * 0.15);
    return { min: low - margin, max: high + margin };
  }
  return { min: Math.min(0, low), max: Math.max(10 * step, high) * 1.1 };
}
