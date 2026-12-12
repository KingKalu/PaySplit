export const maskBeneficiaryAccountNumber = (accountNumber: string): string => {
  if (accountNumber.length <= 4) {
    return "*".repeat(accountNumber.length);
  }

  const visibleDigits = accountNumber.slice(-4);
  return `${"*".repeat(accountNumber.length - visibleDigits.length)}${visibleDigits}`;
};
