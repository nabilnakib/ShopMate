
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "@shopmate/api-client";
import "./Customers.css";

interface Customer {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

interface CustomerPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface CustomerListResponse {
  success: boolean;
  customers: Customer[];
  pagination: CustomerPagination;
}

interface CustomerDetailsResponse {
  success: boolean;
  customer: Customer;
}

const initialPagination: CustomerPagination = {
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 0,
};

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [pagination, setPagination] =
    useState<CustomerPagination>(initialPagination);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] =
    useState<Customer | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState("");
  const [detailsError, setDetailsError] = useState("");

  const loadCustomers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(pagination.page),
        limit: String(pagination.limit),
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      const result = await api.get<CustomerListResponse>(
        `/customers?${params.toString()}`
      );

      setCustomers(result.customers ?? []);
      setPagination(result.pagination ?? initialPagination);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load customers."
      );
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, search]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPagination((previous) => ({ ...previous, page: 1 }));
    setSearch(searchInput.trim());
  }

  function clearSearch() {
    setSearchInput("");
    setSearch("");
    setPagination((previous) => ({ ...previous, page: 1 }));
  }

  async function openCustomer(customer: Customer) {
    setSelectedCustomer(customer);
    setDetailsLoading(true);
    setDetailsError("");

    try {
      const result = await api.get<CustomerDetailsResponse>(
        `/customers/${encodeURIComponent(customer.id)}`
      );
      setSelectedCustomer(result.customer);
    } catch (err) {
      setDetailsError(
        err instanceof Error ? err.message : "Unable to load customer details."
      );
    } finally {
      setDetailsLoading(false);
    }
  }

  return (
    <main className="customers-page">
      <header className="customers-header">
        <div>
          <span className="customers-eyebrow">SHOPMATE ADMINISTRATION</span>
          <h1>Customers</h1>
          <p>Manage registered customers and view their account information.</p>
        </div>

        <button
          className="customer-refresh"
          onClick={() => void loadCustomers()}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </header>

      <section className="customer-stat-card">
        <div className="customer-stat-icon">👥</div>
        <div>
          <span>Total Customers</span>
          <h2>{pagination.total}</h2>
          <p>Registered customer accounts</p>
        </div>
      </section>

      <section className="customer-panel">
        <div className="customer-panel-header">
          <div>
            <h2>All Customers</h2>
            <p>Search and manage customer records.</p>
          </div>
          <span className="customer-count">
            {pagination.total} customers
          </span>
        </div>

        <form className="customer-search" onSubmit={handleSearch}>
          <input
            type="search"
            value={searchInput}
            placeholder="Search by name or email..."
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <button type="submit">Search</button>
          <button type="button" className="customer-clear" onClick={clearSearch}>
            Clear
          </button>
        </form>

        {error && (
          <div className="customer-error">
            <p>{error}</p>
            <button onClick={() => void loadCustomers()}>Try again</button>
          </div>
        )}

        {loading ? (
          <div className="customer-message">Loading customers...</div>
        ) : customers.length === 0 ? (
          <div className="customer-empty">
            <div>👥</div>
            <h3>No customers found</h3>
            <p>
              {search
                ? "Try another search term."
                : "Registered customers will appear here."}
            </p>
          </div>
        ) : (
          <>
            <div className="customer-table-container">
              <table className="customer-table">
                <thead>
                  <tr>
                    <th>CUSTOMER</th>
                    <th>EMAIL ADDRESS</th>
                    <th>ROLE</th>
                    <th>REGISTERED</th>
                    <th>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <div className="customer-name">
                          <div className="customer-avatar">
                            {customer.name.charAt(0).toUpperCase()}
                          </div>
                          <strong>{customer.name}</strong>
                        </div>
                      </td>
                      <td>{customer.email}</td>
                      <td>
                        <span className="customer-role">{customer.role}</span>
                      </td>
                      <td>
                        {new Date(customer.createdAt).toLocaleDateString()}
                      </td>
                      <td>
                        <button
                          className="customer-view-button"
                          onClick={() => void openCustomer(customer)}
                        >
                          View details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <footer className="customer-pagination">
              <span>
                Showing {customers.length} of {pagination.total} customers
              </span>
              <div>
                <button
                  disabled={pagination.page <= 1}
                  onClick={() =>
                    setPagination((previous) => ({
                      ...previous,
                      page: previous.page - 1,
                    }))
                  }
                >
                  Previous
                </button>
                <span>
                  Page {pagination.page} of {Math.max(1, pagination.totalPages)}
                </span>
                <button
                  disabled={
                    pagination.totalPages === 0 ||
                    pagination.page >= pagination.totalPages
                  }
                  onClick={() =>
                    setPagination((previous) => ({
                      ...previous,
                      page: previous.page + 1,
                    }))
                  }
                >
                  Next
                </button>
              </div>
            </footer>
          </>
        )}
      </section>

      {selectedCustomer && (
        <div
          className="customer-modal-overlay"
          onClick={() => setSelectedCustomer(null)}
        >
          <section
            className="customer-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="customer-modal-header">
              <h2>Customer Details</h2>
              <button onClick={() => setSelectedCustomer(null)}>×</button>
            </header>

            {detailsLoading ? (
              <div className="customer-message">Loading customer details...</div>
            ) : detailsError ? (
              <div className="customer-error">{detailsError}</div>
            ) : (
              <>
                <div className="customer-modal-profile">
                  <div className="customer-modal-avatar">
                    {selectedCustomer.name.charAt(0).toUpperCase()}
                  </div>
                  <h3>{selectedCustomer.name}</h3>
                  <p>ShopMate Customer</p>
                </div>

                <div className="customer-detail-list">
                  <div>
                    <span>Full name</span>
                    <strong>{selectedCustomer.name}</strong>
                  </div>
                  <div>
                    <span>Email address</span>
                    <strong>{selectedCustomer.email}</strong>
                  </div>
                  <div>
                    <span>Account role</span>
                    <strong>{selectedCustomer.role}</strong>
                  </div>
                  <div>
                    <span>Registration date</span>
                    <strong>
                      {new Date(selectedCustomer.createdAt).toLocaleString()}
                    </strong>
                  </div>
                  <div>
                    <span>Customer ID</span>
                    <strong className="customer-id">{selectedCustomer.id}</strong>
                  </div>
                </div>
              </>
            )}

            <button
              className="customer-modal-close"
              onClick={() => setSelectedCustomer(null)}
            >
              Close
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
