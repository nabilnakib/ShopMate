
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@shopmate/api-client";
import "./Inventory.css";

interface Product {
  id: string;
  name: string;
  description?: string;
  category?: string;
  price: number;
  stock: number;
  image?: string;
}

interface ProductResponse {
  success: boolean;
  products: Product[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export default function Inventory() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");

  const [selectedProduct, setSelectedProduct] =
    useState<Product | null>(null);

  const [newStock, setNewStock] = useState("");
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const loadInventory = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const result = await api.get<ProductResponse>(
        "/products?page=1&limit=100"
      );

      setProducts(result.products ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load inventory."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const statistics = useMemo(() => {
    const totalProducts = products.length;

    const totalUnits = products.reduce(
      (sum, product) => sum + Number(product.stock || 0),
      0
    );

    const lowStock = products.filter(
      (product) => product.stock > 0 && product.stock <= 10
    ).length;

    const outOfStock = products.filter(
      (product) => product.stock <= 0
    ).length;

    return {
      totalProducts,
      totalUnits,
      lowStock,
      outOfStock,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesSearch =
        product.name.toLowerCase().includes(search.toLowerCase()) ||
        (product.category ?? "").toLowerCase().includes(search.toLowerCase());

      const matchesFilter =
        filter === "ALL" ||
        (filter === "LOW" && product.stock > 0 && product.stock <= 10) ||
        (filter === "OUT" && product.stock <= 0) ||
        (filter === "AVAILABLE" && product.stock > 10);

      return matchesSearch && matchesFilter;
    });
  }, [products, search, filter]);

  function openAdjustment(product: Product) {
    setSelectedProduct(product);
    setNewStock(String(product.stock));
    setSuccessMessage("");
  }

  async function saveAdjustment() {
    if (!selectedProduct) return;

    const quantity = Number(newStock);

    if (!Number.isInteger(quantity) || quantity < 0) {
      setError("Enter a valid non-negative whole number.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccessMessage("");

      await api.patch(
        `/products/${encodeURIComponent(selectedProduct.id)}/stock`,
        { stock: quantity }
      );

      setSuccessMessage(
        `Stock updated successfully for ${selectedProduct.name}.`
      );

      setSelectedProduct(null);
      setNewStock("");

      await loadInventory();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update stock."
      );
    } finally {
      setSaving(false);
    }
  }

  function getStockStatus(stock: number) {
    if (stock <= 0) return "Out of stock";
    if (stock <= 10) return "Low stock";
    return "In stock";
  }

  function getStockClass(stock: number) {
    if (stock <= 0) return "inventory-status-out";
    if (stock <= 10) return "inventory-status-low";
    return "inventory-status-good";
  }

  return (
    <main className="inventory-page">
      <header className="inventory-header">
        <div>
          <span className="inventory-eyebrow">
            SHOPMATE ADMINISTRATION
          </span>
          <h1>Inventory Management</h1>
          <p>
            Monitor product stock levels and manage available quantities.
          </p>
        </div>

        <button
          className="inventory-refresh"
          onClick={() => void loadInventory()}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </header>

      <section className="inventory-stat-grid">
        <div className="inventory-stat-card">
          <span>Total Products</span>
          <h2>{statistics.totalProducts}</h2>
          <p>Products being managed</p>
        </div>

        <div className="inventory-stat-card">
          <span>Total Stock Units</span>
          <h2>{statistics.totalUnits}</h2>
          <p>Units currently available</p>
        </div>

        <div className="inventory-stat-card">
          <span>Low Stock</span>
          <h2 className="inventory-warning-number">
            {statistics.lowStock}
          </h2>
          <p>Products with 1–10 units</p>
        </div>

        <div className="inventory-stat-card">
          <span>Out of Stock</span>
          <h2 className="inventory-danger-number">
            {statistics.outOfStock}
          </h2>
          <p>Products requiring replenishment</p>
        </div>
      </section>

      {successMessage && (
        <div className="inventory-success">
          {successMessage}
        </div>
      )}

      {error && (
        <div className="inventory-error">
          {error}
          <button onClick={() => setError("")}>Dismiss</button>
        </div>
      )}

      <section className="inventory-panel">
        <div className="inventory-panel-header">
          <div>
            <h2>Stock Overview</h2>
            <p>View and update individual product quantities.</p>
          </div>
        </div>

        <div className="inventory-toolbar">
          <input
            type="search"
            placeholder="Search products..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="ALL">All products</option>
            <option value="AVAILABLE">In stock</option>
            <option value="LOW">Low stock</option>
            <option value="OUT">Out of stock</option>
          </select>
        </div>

        {loading ? (
          <div className="inventory-empty">
            Loading inventory...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="inventory-empty">
            <h3>No products found</h3>
            <p>Try changing your search or filter.</p>
          </div>
        ) : (
          <div className="inventory-table-wrapper">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>CATEGORY</th>
                  <th>PRICE</th>
                  <th>AVAILABLE STOCK</th>
                  <th>STATUS</th>
                  <th>ACTION</th>
                </tr>
              </thead>

              <tbody>
                {filteredProducts.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <strong>{product.name}</strong>
                    </td>

                    <td>{product.category || "Uncategorized"}</td>

                    <td>
                      ${Number(product.price).toFixed(2)}
                    </td>

                    <td>
                      <strong>{product.stock}</strong> units
                    </td>

                    <td>
                      <span
                        className={`inventory-status ${getStockClass(
                          product.stock
                        )}`}
                      >
                        {getStockStatus(product.stock)}
                      </span>
                    </td>

                    <td>
                      <button
                        className="inventory-adjust-button"
                        onClick={() => openAdjustment(product)}
                      >
                        Adjust Stock
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedProduct && (
        <div
          className="inventory-modal-overlay"
          onClick={() => setSelectedProduct(null)}
        >
          <section
            className="inventory-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>Adjust Product Stock</h2>

            <p className="inventory-modal-product">
              {selectedProduct.name}
            </p>

            <div className="inventory-current-stock">
              Current stock: <strong>{selectedProduct.stock} units</strong>
            </div>

            <label htmlFor="new-stock">
              New stock quantity
            </label>

            <input
              id="new-stock"
              type="number"
              min="0"
              step="1"
              value={newStock}
              onChange={(event) => setNewStock(event.target.value)}
            />

            <p className="inventory-modal-note">
              This sets the product's total stock quantity.
            </p>

            <div className="inventory-modal-actions">
              <button
                className="inventory-cancel-button"
                onClick={() => setSelectedProduct(null)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                className="inventory-save-button"
                onClick={() => void saveAdjustment()}
                disabled={saving || newStock.trim() === ""}
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
