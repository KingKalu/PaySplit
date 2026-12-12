export const getNextExpectedSalaryDate = (
  expectedSalaryDay: number | null,
  today = new Date(),
): string | null => {
  if (expectedSalaryDay === null) {
    return null;
  }

  if (
    !Number.isInteger(expectedSalaryDay) ||
    expectedSalaryDay < 1 ||
    expectedSalaryDay > 31
  ) {
    throw new RangeError("Expected salary day must be between 1 and 31");
  }
  if (Number.isNaN(today.getTime())) {
    throw new RangeError("Current date must be valid");
  }

  let year = today.getUTCFullYear();
  let month = today.getUTCMonth();
  const currentMonthDueDay = Math.min(
    expectedSalaryDay,
    new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
  );

  if (today.getUTCDate() > currentMonthDueDay) {
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }

  const day = Math.min(
    expectedSalaryDay,
    new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
  );
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
};
