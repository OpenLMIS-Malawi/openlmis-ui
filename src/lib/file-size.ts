export function formatFileSize(
  bytes: number,
  language: string,
  roundingMode?: Intl.NumberFormatOptions['roundingMode'],
) {
  const [divisor, unit]: [number, 'megabyte' | 'kilobyte' | 'byte'] =
    bytes >= 1_000_000
      ? [1_000_000, 'megabyte']
      : bytes >= 1_000
        ? [1_000, 'kilobyte']
        : [1, 'byte'];
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit,
    unitDisplay: unit === 'byte' ? 'long' : 'short',
    maximumFractionDigits: 1,
    roundingMode,
  }).format(bytes / divisor);
}
