import CustomerSupport from "./CustomerSupport";
import { AssistantPanel } from "@shopmate/ui";
import CustomerAccountData from "./CustomerAccountData";

import { useCallback, useEffect, useState } from "react";

import {
  api,
  tokenStorage,
  orderService,
} from "@shopmate/api-client";

import type {
  Order,
  OrderStatus,
} from "@shopmate/api-client";

// ==========================================
// TYPES
// ==========================================

interface CustomerProfile {
  id?: string;
  name: string;
  email: string;
  role?: string;
}

interface CartItem {
  id: string;
  productId?: string;
  quantity: number;
  product?: {
    id: string;
    name: string;
    price: number;
    image?: string | null;
  };
}

interface Cart {
  id?: string;
  items: CartItem[];
}

interface LoginResponse {
  success: boolean;
  message?: string;
  token?: string;
  accessToken?: string;
  user?: CustomerProfile;
  data?: {
    token?: string;
    accessToken?: string;
    user?: CustomerProfile;
  };
}

interface ProfileResponse {
  success: boolean;
  user?: CustomerProfile;
  profile?: CustomerProfile;
  data?: CustomerProfile;
}

interface CartResponse {
  success: boolean;
  cart?: Cart;
  data?: Cart;
}

// ==========================================
// CONSTANTS
// ==========================================

const STATUS_COLORS: Record<OrderStatus, string> = {
  PENDING: "bg-yellow-100 text-yellow-700",
  PROCESSING: "bg-blue-100 text-blue-700",
  SHIPPED: "bg-purple-100 text-purple-700",
  DELIVERED: "bg-green-100 text-green-700",
  CANCELLED: "bg-red-100 text-red-700",
};

const API_ERROR_MESSAGE =
  "Unable to connect to ShopMate API. Please check your connection.";

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : API_ERROR_MESSAGE;
}

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {
  // ========================================
  // STATE
  // ========================================

  const [user, setUser] = useState<CustomerProfile | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);

  const [activeTab, setActiveTab] = useState("dashboard");

  const [loading, setLoading] = useState(true);

  const [ordersLoading, setOrdersLoading] = useState(false);

  const [cartLoading, setCartLoading] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [loginMode, setLoginMode] = useState(true);

  const [authLoading, setAuthLoading] = useState(false);

  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
  });

  // ========================================
  // AUTHENTICATION CHECK
  // ========================================

  const checkAuthentication = useCallback(async () => {
    const token = tokenStorage.get();

    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const response = await api.get<ProfileResponse>("/profile");

      const profile =
        response.user ??
        response.profile ??
        response.data;

      if (!profile) {
        throw new Error("Customer profile not found.");
      }

      setUser(profile);
    } catch (err) {
      tokenStorage.clear();
      setUser(null);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkAuthentication();
  }, [checkAuthentication]);

  // ========================================
  // LOGIN AND REGISTRATION
  // ========================================

  async function handleAuthentication(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setSuccess("");
    setAuthLoading(true);

    try {
      const endpoint = loginMode
        ? "/auth/login"
        : "/auth/register";

      const payload = loginMode
        ? {
            email: authForm.email,
            password: authForm.password,
          }
        : {
            name: authForm.name,
            email: authForm.email,
            password: authForm.password,
          };

      const response = await api.post<LoginResponse>(
        endpoint,
        payload
      );

      const token =
        response.token ??
        response.accessToken ??
        response.data?.token ??
        response.data?.accessToken;

      const authenticatedUser =
        response.user ??
        response.data?.user;

      if (!token) {
        throw new Error(
          "Authentication succeeded without returning a token."
        );
      }

      tokenStorage.set(token);

      if (authenticatedUser) {
        setUser(authenticatedUser);
        setSuccess("Welcome to ShopMate!");
      } else {
        await checkAuthentication();
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setAuthLoading(false);
    }
  }

  // ========================================
  // LOGOUT
  // ========================================

  function handleLogout() {
    tokenStorage.clear();

    setUser(null);
    setOrders([]);
    setCart([]);

    setActiveTab("dashboard");

    setSuccess("");
    setError("");
  }

  // ========================================
  // FETCH CUSTOMER ORDERS
  // ========================================

  const fetchOrders = useCallback(async () => {
    setOrdersLoading(true);
    setError("");

    try {
      const response = await orderService.getMyOrders();

      // FIXED: OrdersResponse contains orders, not data.
      const customerOrders = response.orders ?? [];

      setOrders(customerOrders);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  // ========================================
  // FETCH CUSTOMER CART
  // ========================================

  const fetchCart = useCallback(async () => {
    setCartLoading(true);

    try {
      const response = await api.get<CartResponse>("/cart");

      const customerCart =
        response.cart ??
        response.data;

      setCart(customerCart?.items ?? []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCartLoading(false);
    }
  }, []);

  // ========================================
  // LOAD CUSTOMER DATA
  // ========================================

  useEffect(() => {
    if (!user) return;

    void fetchOrders();
    void fetchCart();
  }, [user, fetchOrders, fetchCart]);

  // ========================================
  // DASHBOARD STATISTICS
  // ========================================

  const totalOrders = orders.length;

  const activeOrders = orders.filter(
    (order) =>
      order.status !== "DELIVERED" &&
      order.status !== "CANCELLED"
  ).length;

  const completedOrders = orders.filter(
    (order) => order.status === "DELIVERED"
  ).length;

  const totalSpending = orders
    .filter((order) => order.status !== "CANCELLED")
    .reduce(
      (total, order) => total + Number(order.total),
      0
    );

  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  // ========================================
  // LOADING SCREEN
  // ========================================

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />

          <p className="mt-5 font-semibold text-gray-600">
            Loading ShopMate...
          </p>
        </div>
      </div>
    );
  }

  // ========================================
  // LOGIN / REGISTRATION SCREEN
  // ========================================

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-950 via-blue-800 to-indigo-700 px-5 py-12">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
          <div className="mb-8 text-center">
            <h1 className="text-4xl font-extrabold text-blue-600">
              ShopMate.
            </h1>

            <p className="mt-3 text-gray-500">
              Your Shopping Destination
            </p>
          </div>

          <h2 className="text-2xl font-bold text-gray-900">
            {loginMode
              ? "Welcome Back!"
              : "Create Your Account"}
          </h2>

          <p className="mt-2 text-sm text-gray-500">
            {loginMode
              ? "Sign in to manage your shopping experience."
              : "Join ShopMate and start shopping today."}
          </p>

          {error && (
            <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-600">
              {error}
            </div>
          )}

          <form
            onSubmit={handleAuthentication}
            className="mt-7 space-y-5"
          >
            {!loginMode && (
              <div>
                <label className="mb-2 block font-semibold">
                  Full Name
                </label>

                <input
                  type="text"
                  required
                  minLength={2}
                  value={authForm.name}
                  onChange={(event) =>
                    setAuthForm({
                      ...authForm,
                      name: event.target.value,
                    })
                  }
                  placeholder="Enter your name"
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-blue-600"
                />
              </div>
            )}

            <div>
              <label className="mb-2 block font-semibold">
                Email Address
              </label>

              <input
                type="email"
                required
                value={authForm.email}
                onChange={(event) =>
                  setAuthForm({
                    ...authForm,
                    email: event.target.value,
                  })
                }
                placeholder="example@email.com"
                className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-2 block font-semibold">
                Password
              </label>

              <input
                type="password"
                required
                minLength={12}
                value={authForm.password}
                onChange={(event) =>
                  setAuthForm({
                    ...authForm,
                    password: event.target.value,
                  })
                }
                placeholder={loginMode ? "Enter your password" : "Use at least 12 characters"}
                className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-xl bg-blue-600 py-4 font-bold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {authLoading
                ? "Please wait..."
                : loginMode
                  ? "Sign In"
                  : "Create Account"}
            </button>
          </form>

          <div className="mt-7 text-center text-sm text-gray-600">
            {loginMode
              ? "Don't have an account?"
              : "Already have an account?"}

            <button
              type="button"
              onClick={() => {
                setLoginMode(!loginMode);
                setError("");
              }}
              className="ml-2 font-bold text-blue-600 hover:underline"
            >
              {loginMode ? "Register" : "Sign In"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ========================================
  // DASHBOARD LAYOUT
  // ========================================

  return (
    <div className="min-h-screen bg-gray-100">
      {/* HEADER */}

      <header className="sticky top-0 z-40 border-b bg-white shadow-sm">
        <div className="flex items-center justify-between px-6 py-5">
          <div>
            <h1 className="text-3xl font-extrabold text-blue-600">
              ShopMate.
            </h1>

            <p className="text-sm text-gray-500">
              Customer Portal
            </p>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => setActiveTab("cart")}
              className="rounded-xl border px-4 py-2 font-semibold hover:bg-gray-50"
            >
              🛒 Cart ({cartCount})
            </button>

            <div className="hidden text-right sm:block">
              <p className="font-bold">{user.name}</p>

              <p className="text-xs text-gray-500">
                {user.email}
              </p>
            </div>

            <button
              onClick={handleLogout}
              className="rounded-xl bg-red-50 px-4 py-2 font-semibold text-red-600 hover:bg-red-100"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl">
        {/* SIDEBAR */}

        <aside className="hidden min-h-screen w-64 border-r bg-white p-5 md:block">
          <p className="mb-5 text-xs font-bold uppercase tracking-wider text-gray-400">
            Customer Menu
          </p>

          {[
            { id: "dashboard", label: "Dashboard", icon: "📊" },
            { id: "orders", label: "My Orders", icon: "📦" },
            { id: "cart", label: "Shopping Cart", icon: "🛒" },
            { id: "returns", label: "Returns", icon: "↩️" },
            { id: "support", label: "Support", icon: "🎧" },
            { id: "wishlist", label: "Wishlist", icon: "♡" },
            { id: "addresses", label: "Addresses", icon: "📍" },
            { id: "profile", label: "My Profile", icon: "👤" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`mb-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left font-semibold transition ${
                activeTab === item.id
                  ? "bg-blue-600 text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </aside>

        {/* MAIN CONTENT */}

        <main className="min-w-0 flex-1 p-5 sm:p-8">
          {/* NOTIFICATIONS */}

          {error && (
            <div className="mb-6 flex items-center justify-between rounded-xl bg-red-50 p-4 text-sm text-red-700">
              {error}

              <button
                onClick={() => setError("")}
                className="font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {success && (
            <div className="mb-6 rounded-xl bg-green-50 p-4 text-sm text-green-700">
              {success}
            </div>
          )}

          {/* MOBILE NAVIGATION */}

          <div className="mb-7 flex gap-2 overflow-x-auto md:hidden">
            {[
              { id: "dashboard", label: "Home" },
              { id: "orders", label: "Orders" },
              { id: "cart", label: "Cart" },
              { id: "returns", label: "Returns" },
              { id: "support", label: "Support" },
              { id: "wishlist", label: "Wishlist" },
              { id: "addresses", label: "Addresses" },
              { id: "profile", label: "Profile" },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold ${
                  activeTab === item.id
                    ? "bg-blue-600 text-white"
                    : "bg-white text-gray-600"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* DASHBOARD */}

          {activeTab === "dashboard" && (
            <div>
              <div className="mb-8">
                <h2 className="text-3xl font-extrabold text-gray-900">
                  Welcome, {user.name}!
                </h2>

                <p className="mt-2 text-gray-500">
                  Here's an overview of your ShopMate account.
                </p>
              </div>

              {/* STATISTICS */}

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-gray-500">
                      Total Orders
                    </p>
                    <span className="text-3xl">📦</span>
                  </div>

                  <p className="mt-5 text-4xl font-extrabold">
                    {totalOrders}
                  </p>

                  <p className="mt-2 text-sm text-gray-400">
                    All your orders
                  </p>
                </div>

                <div className="rounded-2xl bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-gray-500">
                      Active Orders
                    </p>
                    <span className="text-3xl">🚚</span>
                  </div>

                  <p className="mt-5 text-4xl font-extrabold text-blue-600">
                    {activeOrders}
                  </p>

                  <p className="mt-2 text-sm text-gray-400">
                    Currently in progress
                  </p>
                </div>

                <div className="rounded-2xl bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-gray-500">
                      Total Spending
                    </p>
                    <span className="text-3xl">💰</span>
                  </div>

                  <p className="mt-5 text-4xl font-extrabold">
                    {formatCurrency(totalSpending)}
                  </p>

                  <p className="mt-2 text-sm text-gray-400">
                    Excluding cancelled orders
                  </p>
                </div>

                <div className="rounded-2xl bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-gray-500">
                      Completed Orders
                    </p>
                    <span className="text-3xl">✅</span>
                  </div>

                  <p className="mt-5 text-4xl font-extrabold text-green-600">
                    {completedOrders}
                  </p>

                  <p className="mt-2 text-sm text-gray-400">
                    Successfully delivered
                  </p>
                </div>
              </div>

              {/* RECENT ORDERS */}

              <section className="mt-9 rounded-2xl bg-white p-6 shadow-sm">
                <div className="mb-6 flex items-center justify-between">
                  <h3 className="text-xl font-bold">
                    Recent Orders
                  </h3>

                  <button
                    onClick={() => setActiveTab("orders")}
                    className="font-semibold text-blue-600 hover:underline"
                  >
                    View All →
                  </button>
                </div>

                {ordersLoading ? (
                  <p className="py-8 text-center text-gray-500">
                    Loading orders...
                  </p>
                ) : orders.length === 0 ? (
                  <div className="py-10 text-center">
                    <p className="text-5xl">📦</p>

                    <p className="mt-4 font-semibold">
                      No orders yet
                    </p>

                    <p className="mt-2 text-sm text-gray-500">
                      Your orders will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b text-sm text-gray-500">
                          <th className="p-4">Order ID</th>
                          <th className="p-4">Date</th>
                          <th className="p-4">Total</th>
                          <th className="p-4">Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {orders.slice(0, 5).map((order) => (
                          <tr
                            key={order.id}
                            className="border-b last:border-0"
                          >
                            <td className="p-4 font-semibold">
                              {order.orderNumber || order.id.slice(0, 8)}
                            </td>

                            <td className="p-4 text-sm text-gray-500">
                              {formatDate(order.createdAt)}
                            </td>

                            <td className="p-4 font-bold">
                              {formatCurrency(Number(order.total))}
                            </td>

                            <td className="p-4">
                              <span
                                className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_COLORS[order.status]}`}
                              >
                                {order.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* MY ORDERS */}

          {activeTab === "orders" && (
            <section>
              <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-3xl font-extrabold">
                    My Orders
                  </h2>

                  <p className="mt-2 text-gray-500">
                    Track and manage your purchases.
                  </p>
                </div>

                <button
                  onClick={() => void fetchOrders()}
                  className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
                >
                  Refresh Orders
                </button>
              </div>

              {ordersLoading ? (
                <div className="rounded-2xl bg-white p-12 text-center">
                  Loading orders...
                </div>
              ) : orders.length === 0 ? (
                <div className="rounded-2xl bg-white p-12 text-center shadow-sm">
                  <p className="text-6xl">🛍️</p>

                  <h3 className="mt-5 text-xl font-bold">
                    No Orders Found
                  </h3>

                  <p className="mt-3 text-gray-500">
                    You haven't placed any orders yet.
                  </p>

                  <a
                    href="/"
                    className="mt-7 inline-block rounded-xl bg-blue-600 px-7 py-3 font-bold text-white hover:bg-blue-700"
                  >
                    Start Shopping
                  </a>
                </div>
              ) : (
                <div className="space-y-5">
                  {orders.map((order) => (
                    <article
                      key={order.id}
                      className="rounded-2xl bg-white p-6 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="text-sm text-gray-400">
                            Order Number
                          </p>

                          <h3 className="mt-1 text-lg font-bold">
                            {order.orderNumber || order.id}
                          </h3>

                          <p className="mt-1 text-sm text-gray-500">
                            {formatDate(order.createdAt)}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-4 py-2 text-sm font-bold ${STATUS_COLORS[order.status]}`}
                        >
                          {order.status}
                        </span>
                      </div>

                      <div className="mt-6 border-t pt-5">
                        <h4 className="font-bold">
                          Products
                        </h4>

                        <div className="mt-4 space-y-3">
                          {/* FIXED: Safely handle undefined order.items. */}

                          {(order.items ?? []).map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-4 text-sm"
                            >
                              <span className="text-gray-600">
                                {item.product?.name || "Product"} × {item.quantity}
                              </span>

                              <span className="font-semibold">
                                {formatCurrency(
                                  Number(item.price) * item.quantity
                                )}
                              </span>
                            </div>
                          ))}

                        </div>
                      </div>

                      {(order.shipments ?? []).length > 0 && (
                        <div className="mt-5 border-t pt-5">
                          <h4 className="font-bold">Shipment tracking</h4>
                          {(order.shipments ?? []).map((shipment) => (
                            <div key={shipment.id} className="mt-3 rounded-xl bg-gray-50 p-4">
                              <div className="flex flex-wrap justify-between gap-2 text-sm">
                                <span>{shipment.carrier} · {shipment.trackingNumber}</span>
                                <strong>{shipment.status.replaceAll("_", " ")}</strong>
                              </div>
                              {(shipment.events ?? []).map((event) => (
                                <p key={event.id} className="mt-2 text-xs text-gray-500">
                                  {new Date(event.createdAt).toLocaleString()} · {event.description}
                                  {event.location ? ` (${event.location})` : ""}
                                </p>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="mt-5 flex justify-between border-t pt-5">
                        <span className="font-semibold text-gray-500">
                          Order Total
                        </span>

                        <span className="text-xl font-extrabold text-blue-600">
                          {formatCurrency(Number(order.total))}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* SHOPPING CART */}

          {activeTab === "cart" && (
            <section>
              <div className="mb-8 flex items-center justify-between">
                <div>
                  <h2 className="text-3xl font-extrabold">
                    Shopping Cart
                  </h2>

                  <p className="mt-2 text-gray-500">
                    Review your selected products.
                  </p>
                </div>

                <button
                  onClick={() => void fetchCart()}
                  className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
                >
                  Refresh
                </button>
              </div>

              {cartLoading ? (
                <div className="rounded-2xl bg-white p-12 text-center">
                  Loading cart...
                </div>
              ) : cart.length === 0 ? (
                <div className="rounded-2xl bg-white p-12 text-center shadow-sm">
                  <p className="text-6xl">🛒</p>

                  <h3 className="mt-5 text-xl font-bold">
                    Your Cart Is Empty
                  </h3>

                  <p className="mt-3 text-gray-500">
                    Browse our store to discover products.
                  </p>

                  <a
                    href="/"
                    className="mt-7 inline-block rounded-xl bg-blue-600 px-7 py-3 font-bold text-white hover:bg-blue-700"
                  >
                    Explore Products
                  </a>
                </div>
              ) : (
                <div className="rounded-2xl bg-white p-6 shadow-sm">
                  <div className="space-y-5">
                    {cart.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-5 border-b pb-5"
                      >
                        {item.product?.image && (
                          <img
                            src={item.product.image}
                            alt={item.product.name}
                            className="h-20 w-20 rounded-xl bg-gray-50 object-contain"
                          />
                        )}

                        <div className="min-w-0 flex-1">
                          <h3 className="font-bold">
                            {item.product?.name || "Product"}
                          </h3>

                          <p className="mt-2 text-sm text-gray-500">
                            Quantity: {item.quantity}
                          </p>

                          <p className="mt-1 font-semibold text-blue-600">
                            {formatCurrency(
                              Number(item.product?.price ?? 0)
                            )}
                          </p>
                        </div>

                        <p className="font-bold">
                          {formatCurrency(
                            Number(item.product?.price ?? 0) *
                              item.quantity
                          )}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-7 flex justify-between border-t pt-6 text-xl font-extrabold">
                    <span>Cart Total</span>

                    <span className="text-blue-600">
                      {formatCurrency(
                        cart.reduce(
                          (total, item) =>
                            total +
                            Number(item.product?.price ?? 0) *
                              item.quantity,
                          0
                        )
                      )}
                    </span>
                  </div>

                  <a
                    href="/checkout/"
                    className="mt-7 block rounded-xl bg-blue-600 py-4 text-center font-bold text-white hover:bg-blue-700"
                  >
                    Proceed to Checkout →
                  </a>
                </div>
              )}
            </section>
          )}

          {activeTab === "wishlist" && <CustomerAccountData section="wishlist" />}

          {activeTab === "addresses" && <CustomerAccountData section="addresses" />}

          {/* CUSTOMER PROFILE */}

          {activeTab === "profile" && (
            <section>
              <div className="mb-8">
                <h2 className="text-3xl font-extrabold">
                  My Profile
                </h2>

                <p className="mt-2 text-gray-500">
                  Your ShopMate account information.
                </p>
              </div>

              <div className="max-w-2xl rounded-2xl bg-white p-8 shadow-sm">
                <div className="mb-8 flex items-center gap-5">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-100 text-4xl">
                    👤
                  </div>

                  <div>
                    <h3 className="text-2xl font-bold">
                      {user.name}
                    </h3>

                    <p className="text-gray-500">
                      Customer Account
                    </p>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="border-b pb-4">
                    <p className="text-sm text-gray-400">
                      Full Name
                    </p>

                    <p className="mt-2 font-semibold">
                      {user.name}
                    </p>
                  </div>

                  <div className="border-b pb-4">
                    <p className="text-sm text-gray-400">
                      Email Address
                    </p>

                    <p className="mt-2 font-semibold">
                      {user.email}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-gray-400">
                      Account Type
                    </p>

                    <p className="mt-2 font-semibold">
                      {user.role || "CUSTOMER"}
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleLogout}
                  className="mt-9 w-full rounded-xl bg-red-50 py-3 font-bold text-red-600 hover:bg-red-100"
                >
                  Sign Out
                </button>
              </div>
            </section>
          )}

          {activeTab === "returns" && <CustomerSupport page="returns" />}
          {activeTab === "support" && <CustomerSupport page="support" />}

          <AssistantPanel surface="account" />

          {/* FOOTER */}

          <footer className="mt-12 border-t border-gray-200 py-7 text-center text-sm text-gray-400">
            <p className="font-bold text-blue-600">
              ShopMate.
            </p>

            <p className="mt-2">
              Your Shopping Destination.
            </p>

            <p className="mt-3">
              © 2026 ShopMate. All rights reserved.
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default App;
