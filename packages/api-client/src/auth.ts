import { api, tokenStorage } from "./client";

export interface User {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "ADMIN" | "CATALOG_MANAGER" | "ORDER_MANAGER" | "INVENTORY_MANAGER" | "SUPPORT_AGENT";
}

export interface AuthResult {
  success: boolean;
  message?: string;
  token: string;
  user: User;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export const authService = {
  async register(input: RegisterInput): Promise<AuthResult> {
    const result = await api.post<AuthResult>(
      "/auth/register",
      input
    );

    if (result.token) {
      tokenStorage.set(result.token);
    }

    return result;
  },

  async login(input: LoginInput): Promise<AuthResult> {
    const result = await api.post<AuthResult>(
      "/auth/login",
      input
    );

    if (result.token) {
      tokenStorage.set(result.token);
    }

    return result;
  },

  logout(): void {
    tokenStorage.clear();
  },

  isAuthenticated(): boolean {
    return Boolean(tokenStorage.get());
  },
};