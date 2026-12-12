
import { useState, type FormEvent } from "react";
import { authService, type User } from "@shopmate/api-client";
import "./Login.css";

interface LoginProps {
  onLogin: (user: User) => void;
}

export default function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await authService.login({
        email: email.trim(),
        password,
      });

      if (!result.token || !result.user) {
        throw new Error("The server did not return valid login credentials.");
      }

      if (result.user.role !== "ADMIN") {
        authService.logout();
        throw new Error("Access denied. An administrator account is required.");
      }

      onLogin(result.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Login failed. Please check your credentials."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-logo">S</div>

        <h1>ShopMate</h1>
        <p className="login-subtitle">Administrator Portal</p>

        <div className="login-divider" />

        <h2>Welcome back</h2>
        <p className="login-description">
          Sign in to manage your store.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="admin-email">Email address</label>
          <input
            id="admin-email"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            required
            disabled={loading}
          />

          <label htmlFor="admin-password">Password</label>
          <input
            id="admin-password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            disabled={loading}
          />

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="login-submit"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="login-security">
          <span>🔒</span> Secure administrator access
        </p>

        <p className="login-copyright">
          © 2026 ShopMate. All rights reserved.
        </p>
      </section>
    </main>
  );
}
