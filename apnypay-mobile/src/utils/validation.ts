export function sanitizeDigits(input: string, maxLength?: number): string {
  const digits = input.replace(/\D/g, '');
  return maxLength ? digits.slice(0, maxLength) : digits;
}

export function validateFullName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'Please enter your full name.';
  }
  if (trimmed.length < 2) {
    return 'Full name must be at least 2 characters.';
  }
  return '';
}

export function validateEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed) {
    return 'Please enter your email address.';
  }
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return '';
}

export function validateIndianMobile(mobile: string): string {
  const cleaned = mobile.trim();
  if (!cleaned) {
    return 'Please enter your mobile number.';
  }
  if (!/^\d{10}$/.test(cleaned)) {
    return 'Mobile number must be exactly 10 digits.';
  }
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    return 'Please enter a valid Indian mobile number.';
  }
  return '';
}

export function validateOtp(otp: string): string {
  const cleaned = otp.trim();
  if (!cleaned) {
    return 'Please enter the 6-digit OTP.';
  }
  if (!/^\d{6}$/.test(cleaned)) {
    return 'OTP must be exactly 6 numeric digits.';
  }
  return '';
}

export function validateMpin(mpin: string): string {
  const cleaned = mpin.trim();
  if (!cleaned) {
    return 'Please enter your 4-digit MPIN.';
  }
  if (!/^\d{4}$/.test(cleaned)) {
    return 'MPIN must be exactly 4 numeric digits.';
  }
  return '';
}

export function validateAmount(rawAmount: string, min = 1, max = 100000): string {
  const num = Number(rawAmount);
  if (!rawAmount.trim() || Number.isNaN(num)) {
    return 'Please enter a valid numeric amount.';
  }
  if (num < min) {
    return `Minimum amount is ₹${min.toLocaleString('en-IN')}.`;
  }
  if (num > max) {
    return `Maximum amount is ₹${max.toLocaleString('en-IN')}.`;
  }
  return '';
}
