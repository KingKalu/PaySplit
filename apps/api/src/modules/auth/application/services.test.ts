import assert from "node:assert/strict";
import { test } from "node:test";
import type { IAuthProvider } from "../../../shared/domain/interfaces.js";
import type { AuthRepository } from "../domain/interfaces.js";
import { AuthService } from "./services.js";

test("registration delegates the normalized registration data to the auth provider", async () => {
  let received: unknown[] = [];
  const provider: IAuthProvider = {
    async signUp(...args) {
      received = args;
      return Response.json({ created: true });
    },
    async signIn() {
      return Response.json({});
    },
    async signOut() {
      return Response.json({});
    },
    async getSession() {
      return Response.json({});
    },
    async requestPasswordReset() {
      return Response.json({});
    },
    async resetPassword() {
      return Response.json({});
    },
    async changePassword() {
      return Response.json({});
    },
    async sendVerificationEmail() {
      return Response.json({});
    },
    async verifyEmail() {
      return Response.json({});
    },
  };
  const repository: AuthRepository = {
    async createSession(session) {
      return session;
    },
  };
  const service = new AuthService(provider, repository);

  const response = await service.signUp({
    name: "Ada Lovelace",
    email: "ada@example.com",
    password: "A-long-password1!",
  });

  assert.deepEqual(received, [
    "Ada Lovelace",
    "ada@example.com",
    "A-long-password1!",
  ]);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { created: true });
});

test("login forwards the remember-me setting to the auth provider", async () => {
  let received: unknown[] = [];
  const provider: IAuthProvider = {
    async signUp() {
      return Response.json({});
    },
    async signIn(...args) {
      received = args;
      return Response.json({ authenticated: true });
    },
    async signOut() {
      return Response.json({});
    },
    async getSession() {
      return Response.json({});
    },
    async requestPasswordReset() {
      return Response.json({});
    },
    async resetPassword() {
      return Response.json({});
    },
    async changePassword() {
      return Response.json({});
    },
    async sendVerificationEmail() {
      return Response.json({});
    },
    async verifyEmail() {
      return Response.json({});
    },
  };
  const service = new AuthService(provider, {
    async createSession(session) {
      return session;
    },
  });

  await service.login({
    email: "ada@example.com",
    password: "A-long-password1!",
    rememberMe: false,
  });

  assert.deepEqual(received, ["ada@example.com", "A-long-password1!", false]);
});

test("email verification delegates the code and email without changing state locally", async () => {
  let received: unknown[] = [];
  const provider: IAuthProvider = {
    async signUp() {
      return Response.json({});
    },
    async signIn() {
      return Response.json({});
    },
    async signOut() {
      return Response.json({});
    },
    async getSession() {
      return Response.json({});
    },
    async requestPasswordReset() {
      return Response.json({});
    },
    async resetPassword() {
      return Response.json({});
    },
    async changePassword() {
      return Response.json({});
    },
    async sendVerificationEmail() {
      return Response.json({});
    },
    async verifyEmail(...args) {
      received = args;
      return Response.json({ verified: true });
    },
  };
  const service = new AuthService(provider, {
    async createSession(session) {
      return session;
    },
  });

  const response = await service.verifyEmail("ada@example.com", "123456");

  assert.deepEqual(received, ["ada@example.com", "123456"]);
  assert.deepEqual(await response.json(), { verified: true });
});
