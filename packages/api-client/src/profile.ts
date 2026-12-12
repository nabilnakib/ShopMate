import { api } from "./client";

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "ADMIN";
  createdAt?: string;
  updatedAt?: string;
};

export type UpdateProfileInput = {
  name?: string;
  email?: string;
};

export async function getProfile(): Promise<UserProfile> {
  return api.get<UserProfile>("/profile");
}

export async function updateProfile(
  data: UpdateProfileInput
): Promise<UserProfile> {
  return api.patch<UserProfile>("/profile", data);
}