export function formatInr(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) {
    return '₹0.00';
  }
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTimestamp(isoString?: string | null): string {
  if (!isoString) return 'Just now';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function maskMobile(mobile?: string | null): string {
  if (!mobile || mobile.length < 4) return mobile || '';
  return `••••••${mobile.slice(-4)}`;
}
