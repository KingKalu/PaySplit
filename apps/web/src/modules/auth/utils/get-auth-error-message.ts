import axios from "axios";

export const getAuthErrorMessage = (
  error: unknown,
  fallback: string,
): string => {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }

  const data = error.response?.data;
  if (typeof data === "object" && data !== null && "message" in data) {
    const message = data.message;
    if (typeof message === "string") {
      return message;
    }
  }

  return error.response
    ? "We couldn't complete that request. Please check your details and try again."
    : "Unable to connect. Check your internet connection and try again.";
};
