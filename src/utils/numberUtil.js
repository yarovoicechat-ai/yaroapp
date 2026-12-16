/**
 * Currency & Number Formatting Utility
 *
 * Formats large amounts with standard abbreviations (K, M, B, T) starting at 100,000 (100K):
 * - < 100,000 => exact number ('950', '12,500', '99,999')
 * - 100,000 - 999,999 => '100K', '150K', '999K'
 * - 1,000,000 - 999,999,999 => '1M', '1.5M', '100M'
 * - 1,000,000,000 - 999,999,999,999 => '1B', '2.5B', '100B'
 * - >= 1,000,000,000,000 => '1T', '2.5T'
 */
export const formatCompactBalance = (value, options = {}) => {
  const amount = Number(value);
  if (isNaN(amount) || !isFinite(amount) || amount === 0) return '0';
  if (amount < 0) return `-${formatCompactBalance(-amount, options)}`;

  if (amount < 100000) {
    return Math.floor(amount).toLocaleString('en-US');
  }

  const { maxDecimals = 1 } = options;
  const factor = Math.pow(10, maxDecimals);
  const formatUnit = (val, suffix) => {
    if (val >= 100) return `${Math.floor(val)}${suffix}`;
    const floored = Math.floor(val * factor + 1e-9) / factor;
    const str = floored.toFixed(maxDecimals).replace(/\.0+$/, '');
    return `${str}${suffix}`;
  };

  if (amount >= 1e12) {
    if (amount >= 999.9e12) {
      return '999T+';
    }
    return formatUnit(amount / 1e12, 'T');
  }
  if (amount >= 1e9) {
    return formatUnit(amount / 1e9, 'B');
  }
  if (amount >= 1e6) {
    return formatUnit(amount / 1e6, 'M');
  }
  if (amount >= 1e3) {
    return formatUnit(amount / 1e3, 'K');
  }

  return amount.toLocaleString('en-IN');
};

export const formatDiamondValue = (value) => formatCompactBalance(value);
export const formatBeanValue = (value) => formatCompactBalance(value);

export default formatCompactBalance;
