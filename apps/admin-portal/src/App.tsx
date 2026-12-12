
import "./App.css";

import { useCallback, useEffect, useState } from "react";

import {
  authService,
  orderService,
  type Order,
  type OrderStatus,
  type User,
} from "@shopmate/api-client";

import Login from "./Login";
import Products from "./Products";
import Customers from "./Customers";
import Inventory from "./Inventory";
import Operations from "./Operations";
import ContentManager from "./ContentManager";
import LogisticsManagement from "./LogisticsManagement";
import StaffManagement from "./StaffManagement";
import { AssistantPanel } from "@shopmate/ui";

const menuItems = [
  { id: "dashboard", label: "Dashboard", icon: "▦" },
  { id: "orders", label: "Orders", icon: "📦" },
  { id: "products", label: "Products", icon: "🛍️" },
  { id: "customers", label: "Customers", icon: "👥" },
  { id: "inventory", label: "Inventory", icon: "📦" },
  { id: "warehouses", label: "Warehouses & Logistics", icon: "🏬" },
  { id: "returns", label: "Returns", icon: "↩️" },
  { id: "shipping", label: "Shipping", icon: "🚚" },
  { id: "support", label: "Support", icon: "🎧" },
  { id: "reviews", label: "Reviews", icon: "⭐" },
  { id: "reports", label: "Reports", icon: "📊" },
  { id: "content", label: "Content", icon: "📝" },
  { id: "staff", label: "Staff & Permissions", icon: "🛡️" },
  { id: "settings", label: "Settings", icon: "⚙️" },
];

function getSavedAdmin(): User | null {
  if (!authService.isAuthenticated()) return null;

  try {
    const saved = localStorage.getItem("shopmate_admin_user");
    if (!saved) return null;

    const user = JSON.parse(saved) as User;

    return user.role === "ADMIN" ? user : null;
  } catch {
    return null;
  }
}

function formatCurrency(value: number | string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(value) || 0);
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString();
}

function getStatusColor(status: OrderStatus) {
  switch (status) {
    case "DELIVERED":
      return "status-delivered";
    case "CANCELLED":
      return "status-cancelled";
    case "PROCESSING":
      return "status-processing";
    case "SHIPPED":
      return "status-shipped";
    default:
      return "status-pending";
  }
}

function App() {
  const [adminUser, setAdminUser] = useState<User | null>(
    getSavedAdmin
  );

  const [activePage, setActivePage] = useState("dashboard");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updatingOrder, setUpdatingOrder] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!adminUser) return;

    try {
      setLoading(true);
      setError("");

      const response = await orderService.getAllOrders();

      const receivedOrders =
       response.orders ?? []

      setOrders(receivedOrders);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to retrieve orders.";

      if (
        message.includes("401") ||
        message.toLowerCase().includes("unauthorized") ||
        message.toLowerCase().includes("authentication")
      ) {
        authService.logout();
        localStorage.removeItem("shopmate_admin_user");
        setAdminUser(null);
        setError("Session expired. Please log in again.");
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }, [adminUser]);

  useEffect(() => {
    if (adminUser) {
      void loadOrders();
    }
  }, [adminUser, loadOrders]);

  function handleLogin(user: User) {
    if (user.role !== "ADMIN") return;

    localStorage.setItem(
      "shopmate_admin_user",
      JSON.stringify(user)
    );

    setAdminUser(user);
    setActivePage("dashboard");
  }

  function handleLogout() {
    authService.logout();
    localStorage.removeItem("shopmate_admin_user");

    setAdminUser(null);
    setOrders([]);
    setError("");
    setActivePage("dashboard");
  }

  async function updateStatus(
    orderId: string,
    status: OrderStatus
  ) {
    try {
      setUpdatingOrder(orderId);
      setError("");

      await orderService.updateStatus(orderId, { status });

      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update order."
      );
    } finally {
      setUpdatingOrder(null);
    }
  }

  function navigate(page: string) {
    setActivePage(page);
    setMobileMenuOpen(false);
  }

  const stats = {
    totalOrders: orders.length,

    pendingOrders: orders.filter(
      (order) => order.status === "PENDING"
    ).length,

    processingOrders: orders.filter(
      (order) => order.status === "PROCESSING"
    ).length,

    deliveredOrders: orders.filter(
      (order) => order.status === "DELIVERED"
    ).length,

    totalRevenue: orders
      .filter((order) => order.status !== "CANCELLED")
      .reduce(
        (sum, order) => sum + Number(order.total),
        0
      ),
  };

  const filteredOrders = orders.filter((order) => {
    const query = search.toLowerCase();

    return (
      (order.orderNumber ?? order.id)
        .toLowerCase()
        .includes(query) ||
      (order.customerName ?? "")
        .toLowerCase()
        .includes(query) ||
      order.status.toLowerCase().includes(query)
    );
  });

  if (!adminUser) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="admin-layout">

      <aside
        className={`sidebar ${
          mobileMenuOpen ? "sidebar-open" : ""
        }`}
      >
        <div className="brand">
          <div className="brand-icon">S</div>

          <div>
            <h2>ShopMate</h2>
            <p>ADMIN PANEL</p>
          </div>
        </div>

        <div className="sidebar-label">MAIN MENU</div>

        <nav className="navigation">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`nav-item ${
                activePage === item.id ? "nav-active" : ""
              }`}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>

              {item.id === "orders" &&
                stats.pendingOrders > 0 && (
                  <span className="nav-count">
                    {stats.pendingOrders}
                  </span>
                )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="admin-profile">
            <div className="profile-avatar">
              {adminUser.name?.charAt(0).toUpperCase() || "A"}
            </div>

            <div>
              <h4>{adminUser.name}</h4>
              <p>Administrator</p>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-area">

        <header className="topbar">
          <div className="topbar-left">

            <button
              className="mobile-menu-button"
              onClick={() =>
                setMobileMenuOpen(!mobileMenuOpen)
              }
            >
              ☰
            </button>

            <div>
              <h2>
                {
                  menuItems.find(
                    (item) => item.id === activePage
                  )?.label
                }
              </h2>

              <p>ShopMate Administration</p>
            </div>
          </div>

          <div className="topbar-right">
            <button
              className="refresh-button"
              onClick={() => void loadOrders()}
              disabled={loading}
            >
              ↻ Refresh
            </button>

            <div className="topbar-avatar">
              {adminUser.name?.charAt(0).toUpperCase() || "A"}
            </div>

            <button
              className="refresh-button"
              onClick={handleLogout}
            >
              Logout
            </button>
          </div>
        </header>

        <main className="dashboard-content">

          {error && (
            <div className="error-banner">
              <span>{error}</span>

              <button onClick={() => void loadOrders()}>
                Retry
              </button>
            </div>
          )}

          {activePage === "dashboard" && (
            <>
              <div className="welcome-section">
                <div>
                  <h1>Dashboard Overview</h1>

                  <p>
                    Monitor your store performance and manage
                    your business.
                  </p>
                </div>

                <span className="date-label">
                  {new Date().toLocaleDateString()}
                </span>
              </div>

              <section className="stats-grid">

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Total Revenue</span>
                    <span className="stat-icon revenue-icon">
                      ৳
                    </span>
                  </div>

                  <h2>
                    {loading
                      ? "Loading..."
                      : formatCurrency(stats.totalRevenue)}
                  </h2>

                  <p>From non-cancelled orders</p>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Total Orders</span>
                    <span className="stat-icon orders-icon">
                      📦
                    </span>
                  </div>

                  <h2>
                    {loading ? "..." : stats.totalOrders}
                  </h2>

                  <p>All recorded orders</p>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Pending Orders</span>
                    <span className="stat-icon pending-icon">
                      ⏳
                    </span>
                  </div>

                  <h2>
                    {loading ? "..." : stats.pendingOrders}
                  </h2>

                  <p>Awaiting processing</p>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Delivered Orders</span>
                    <span className="stat-icon delivered-icon">
                      ✓
                    </span>
                  </div>

                  <h2>
                    {loading ? "..." : stats.deliveredOrders}
                  </h2>

                  <p>Successfully delivered</p>
                </div>

              </section>

              <section className="secondary-grid">

                <div className="panel">
                  <div className="panel-header">
                    <h3>Order Status Overview</h3>
                  </div>

                  <div className="status-overview">

                    {[
                      {
                        label: "Pending",
                        value: stats.pendingOrders,
                        className: "pending-bar",
                      },
                      {
                        label: "Processing",
                        value: stats.processingOrders,
                        className: "processing-bar",
                      },
                      {
                        label: "Delivered",
                        value: stats.deliveredOrders,
                        className: "delivered-bar",
                      },
                    ].map((item) => (
                      <div key={item.label}>
                        <div className="status-row">
                          <span>{item.label}</span>
                          <strong>{item.value}</strong>
                        </div>

                        <div className="progress-track">
                          <div
                            className={`progress-bar ${item.className}`}
                            style={{
                              width: `${
                                stats.totalOrders
                                  ? (item.value /
                                      stats.totalOrders) *
                                    100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}

                  </div>
                </div>

                <div className="panel">
                  <div className="panel-header">
                    <h3>Quick Actions</h3>
                  </div>

                  <div className="quick-actions">
                    <button onClick={() => navigate("orders")}>
                      📦 Manage Orders
                    </button>

                    <button onClick={() => navigate("products")}>
                      🛍️ Manage Products
                    </button>

                    <button onClick={() => navigate("customers")}>
                      👥 View Customers
                    </button>

                    <button onClick={() => navigate("inventory")}>
                      📊 Manage Inventory
                    </button>
                  </div>
                </div>

              </section>

              <section className="panel orders-panel">
                <div className="panel-header">
                  <div>
                    <h3>Recent Orders</h3>
                    <p>Latest orders from your store.</p>
                  </div>

                  <button
                    className="view-all-button"
                    onClick={() => navigate("orders")}
                  >
                    View All →
                  </button>
                </div>

                <OrderTable
                  orders={orders.slice(0, 5)}
                  loading={loading}
                  updatingOrder={updatingOrder}
                  onUpdateStatus={updateStatus}
                />
              </section>
            </>
          )}

          {activePage === "orders" && (
            <section className="panel orders-panel">
              <div className="panel-header">
                <div>
                  <h3>Order Management</h3>
                  <p>View and update customer orders.</p>
                </div>

                <button
                  className="refresh-button"
                  onClick={() => void loadOrders()}
                >
                  ↻ Refresh
                </button>
              </div>

              <input
                className="search-input"
                placeholder="Search orders, customers or status..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />

              <OrderTable
                orders={filteredOrders}
                loading={loading}
                updatingOrder={updatingOrder}
                onUpdateStatus={updateStatus}
              />
            </section>
          )}

          {activePage === "products" && <Products />}

          {activePage === "customers" && <Customers />}

          {activePage === "inventory" && <Inventory />}
          {activePage === "warehouses" && <LogisticsManagement />}

          {(activePage === "returns" || activePage === "shipping" || activePage === "support" || activePage === "reviews" || activePage === "reports") && <Operations page={activePage} />}

          {activePage === "content" && <ContentManager />}
          {activePage === "staff" && <StaffManagement />}

          {activePage === "settings" && (
            <PlaceholderPage
              title="Settings"
              description="Configure your ShopMate administration settings."
            />
          )}

        </main>

        {adminUser && <AssistantPanel surface="admin" />}

        <footer className="dashboard-footer">
          © 2026 ShopMate. All rights reserved.
        </footer>

      </div>
    </div>
  );
}

function OrderTable({
  orders,
  loading,
  updatingOrder,
  onUpdateStatus,
}: {
  orders: Order[];
  loading: boolean;
  updatingOrder: string | null;
  onUpdateStatus: (
    id: string,
    status: OrderStatus
  ) => void;
}) {
  if (loading) {
    return (
      <div className="empty-state">
        Loading orders...
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon">📦</div>
        <h3>No orders found</h3>
        <p>
          Orders will appear here when customers place them.
        </p>
      </div>
    );
  }

  return (
    <div className="table-wrapper">
      <table className="orders-table">
        <thead>
          <tr>
            <th>ORDER</th>
            <th>CUSTOMER</th>
            <th>DATE</th>
            <th>AMOUNT</th>
            <th>PAYMENT</th>
            <th>STATUS</th>
            <th>UPDATE STATUS</th>
          </tr>
        </thead>

        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td className="order-number">
                {order.orderNumber ?? order.id.slice(0, 8)}
              </td>

              <td>
                <strong>
                  {order.customerName ??
                    order.user?.name ??
                    "Customer"}
                </strong>

                <small>
                  {order.customerEmail ??
                    order.user?.email ??
                    ""}
                </small>
              </td>

              <td>{formatDate(order.createdAt)}</td>

              <td className="amount-cell">
                {formatCurrency(order.total)}
              </td>

              <td>
                <strong>{order.paymentMethod === "ONLINE_PAYMENT" ? "Online" : "Cash on delivery"}</strong>
                <small>{order.paymentMethod === "ONLINE_PAYMENT" ? (order.payments?.[0]?.status ?? "UNPAID") : "Due on delivery"}</small>
              </td>

              <td>
                <span
                  className={`status-badge ${getStatusColor(
                    order.status
                  )}`}
                >
                  {order.status}
                </span>
              </td>

              <td>
                <select
                  className="status-select"
                  value={order.status}
                  disabled={updatingOrder === order.id}
                  onChange={(event) =>
                    onUpdateStatus(
                      order.id,
                      event.target.value as OrderStatus
                    )
                  }
                >
                  <option value="PENDING">Pending</option>
                  <option value="PROCESSING">Processing</option>
                  <option value="SHIPPED">Shipped</option>
                  <option value="DELIVERED">Delivered</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlaceholderPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <section className="panel placeholder-page">
      <div className="empty-icon">🚧</div>
      <h2>{title}</h2>
      <p>{description}</p>
      <span>Module pending implementation</span>
    </section>
  );
}

export default App;