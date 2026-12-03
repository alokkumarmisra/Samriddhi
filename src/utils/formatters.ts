/**
 * Indian locale formatters for INR currency, DD/MM/YYYY dates, and mobile numbers.
 */
export function formatINR(amount: number | null | undefined): string {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatINDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatINDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSingleIndianMobile(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return phone;
}

export function formatIndianMobile(phone: string | null | undefined): string {
  if (!phone) return '—';
  if (/[/,|;]/.test(phone)) {
    const parts = phone
      .split(/[/,|;]+/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map(formatSingleIndianMobile);
    return parts.length > 0 ? parts.join(' / ') : '—';
  }
  return formatSingleIndianMobile(phone);
}

export function formatDuration(minutes: number | null | undefined): string {
  const mins = Math.max(0, Math.round(Number(minutes) || 0));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs === 0) return `${rem}m`;
  if (rem === 0) return `${hrs}h`;
  return `${hrs}h ${rem}m`;
}

export function buildWhatsAppShareUrl(phone: string, text: string): string {
  const primary = (phone || '').split(/[/,|;]/)[0] || '';
  const digits = primary.replace(/\D/g, '');
  const fullNumber = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(text);
  return fullNumber
    ? `https://wa.me/${fullNumber}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
