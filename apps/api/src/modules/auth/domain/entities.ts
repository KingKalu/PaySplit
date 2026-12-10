export class Session {
  constructor(
    readonly id: string,
    readonly userId: string,
    readonly token: string,
    readonly expiresAt: Date,
    readonly createdAt: Date,
    readonly updatedAt: Date,
    readonly ipAddress: string | null,
    readonly userAgent: string | null,
  ) {}
}