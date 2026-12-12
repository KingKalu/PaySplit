export const formatMinorUnits = (amount: bigint): string => {
  const sign = amount < 0n ? "-" : "";
  const absoluteAmount = amount < 0n ? -amount : amount;
  const majorUnits = absoluteAmount / 100n;
  const minorUnits = (absoluteAmount % 100n).toString().padStart(2, "0");

  return `${sign}${majorUnits}.${minorUnits}`;
};
