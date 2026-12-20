// Shared input sanitizers & validators for ApnyPay frontend

export const sanitizeMobile = (value = '') =>
  String(value).replace(/\D/g, '').slice(0, 10);

export const sanitizeOtp = (value = '') =>
  String(value).replace(/\D/g, '').slice(0, 6);

export const sanitizeMpin = (value = '') =>
  String(value).replace(/\D/g, '').slice(0, 4);

export const sanitizePositiveDecimal = (value = '') => {
  const cleaned = String(value).replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 1) return cleaned;
  return parts[0] + '.' + parts.slice(1).join('').slice(0, 2);
};

export const validateMobile = (mobile) => {
  if (!mobile || !mobile.trim()) {
    return 'Please enter your mobile number.';
  }
  const trimmed = mobile.trim();
  if (!/^\d{10}$/.test(trimmed)) {
    return 'Mobile number must be exactly 10 digits.';
  }
  if (!/^[6-9]\d{9}$/.test(trimmed)) {
    return 'Please enter a valid mobile number.';
  }
  return '';
};

export const validateOtp = (otp) => {
  if (!otp || !otp.trim()) {
    return 'Please enter the OTP.';
  }
  if (!/^\d{6}$/.test(otp.trim())) {
    return 'Invalid OTP. Please try again.';
  }
  return '';
};

export const validateFullName = (name) => {
  if (!name || !name.trim()) {
    return 'Please enter your full name.';
  }
  if (name.trim().length < 2) {
    return 'Full name must be at least 2 characters.';
  }
  return '';
};

export const validateEmail = (email) => {
  if (!email || !email.trim()) {
    return 'Please enter your email address.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return 'Please enter a valid email address.';
  }
  return '';
};

export const validateMpin = (mpin) => {
  if (!mpin || !mpin.trim()) {
    return 'Please enter your 4-digit MPIN.';
  }
  if (!/^\d{4}$/.test(mpin.trim())) {
    return 'MPIN must be exactly 4 numeric digits.';
  }
  return '';
};

export const validatePasswordStrength = (password) => {
  if (!password) {
    return 'Password is required.';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include uppercase, lowercase, and a numeric digit.';
  }
  return '';
};

export const validateAmount = (amount, { min = 1, max = 100000, balance = null } = {}) => {
  if (amount === '' || amount === null || amount === undefined) {
    return 'Please enter an amount.';
  }
  const num = Number(amount);
  if (Number.isNaN(num) || num <= 0) {
    return 'Amount must be a positive number greater than zero.';
  }
  if (num < min) {
    return `Minimum amount is ₹${min}.`;
  }
  if (num > max) {
    return `Maximum amount is ₹${max.toLocaleString('en-IN')}.`;
  }
  if (balance !== null && num > Number(balance)) {
    return `Insufficient wallet balance (Available: ₹${Number(balance).toFixed(2)}).`;
  }
  return '';
};
