export type TransactionDateRange = {
  gte?: Date;
  lt?: Date;
};

export const getTransactionDateRange = (
  startDate?: string,
  endDate?: string,
): TransactionDateRange | undefined => {
  if (!startDate && !endDate) {
    return undefined;
  }

  const range: TransactionDateRange = {};
  if (startDate) {
    range.gte = new Date(`${startDate}T00:00:00.000Z`);
  }
  if (endDate) {
    const endExclusive = new Date(`${endDate}T00:00:00.000Z`);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    range.lt = endExclusive;
  }

  return range;
};
