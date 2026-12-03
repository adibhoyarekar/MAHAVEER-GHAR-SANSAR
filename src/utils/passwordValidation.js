export const MIN_PASSWORD_LENGTH = 8;

/**
 * Evaluates password strength against the 5 required criteria.
 * Returns individual rule statuses along with met/remaining counts.
 */
export function evaluatePassword(password) {
  const length = password.length;
  const charsNeeded = Math.max(0, MIN_PASSWORD_LENGTH - length);

  const rules = [
    {
      id: 'length',
      label: 'At least 8 characters',
      hint: charsNeeded > 0 ? `${charsNeeded} more needed` : 'Met',
      met: length >= MIN_PASSWORD_LENGTH,
    },
    {
      id: 'uppercase',
      label: 'Uppercase letter (A-Z)',
      hint: /[A-Z]/.test(password) ? 'Met' : 'Remaining',
      met: /[A-Z]/.test(password),
    },
    {
      id: 'lowercase',
      label: 'Lowercase letter (a-z)',
      hint: /[a-z]/.test(password) ? 'Met' : 'Remaining',
      met: /[a-z]/.test(password),
    },
    {
      id: 'number',
      label: 'Number (0-9)',
      hint: /[0-9]/.test(password) ? 'Met' : 'Remaining',
      met: /[0-9]/.test(password),
    },
    {
      id: 'special',
      label: 'Special character (!@#$...)',
      hint: /[^A-Za-z0-9]/.test(password) ? 'Met' : 'Remaining',
      met: /[^A-Za-z0-9]/.test(password),
    },
  ];

  const metCount = rules.filter((rule) => rule.met).length;
  const remainingCount = rules.length - metCount;

  return {
    rules,
    metCount,
    remainingCount,
    totalCount: rules.length,
    isValid: remainingCount === 0,
  };
}
