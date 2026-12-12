export type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data: T;
};

export type ApiRequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  token?: string;
};

let apiBaseUrl = "http://localhost:8000/api";

export function configureApiClient(baseUrl: string) {
  apiBaseUrl = baseUrl.replace(/\/+$/, "");
}

export const tokenStorage = {
  get(): string | null {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem("shopmate-token");
  },

  set(token: string): void {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("shopmate-token", token);
    }
  },

  clear(): void {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("shopmate-token");
    }
  },
};

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { token, headers, body, ...requestOptions } = options;

  const authToken = token ?? tokenStorage.get();

  const response = await fetch(
    `${apiBaseUrl}${path.startsWith("/") ? path : `/${path}`}`,
    {
      ...requestOptions,
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...headers,
      },
      ...(body !== undefined
        ? { body: JSON.stringify(body) }
        : {}),
    },
  );

  const contentType = response.headers.get("content-type") || "";

  const result = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      typeof result === "object" && result !== null && "message" in result
        ? String(result.message)
        : `Request failed with status ${response.status}`;

    throw new ApiError(message, response.status, result);
  }

  return result as T;
}

export const api = {
  get: <T>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "GET" }),

  post: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),

  put: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "PUT", body }),

  patch: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "PATCH", body }),

  delete: <T>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "DELETE" }),
};