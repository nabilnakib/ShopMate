
import { useEffect, useMemo, useState } from "react";

type Product = {
  id: string;
  name: string;
  description?: string;
  price: number;
  image?: string;
  category?: string;
  stock: number;
};

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api";

export default function Products() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    description: "",
    price: "",
    image: "",
    category: "",
    stock: "",
  });

  async function loadProducts() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/products`);
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load products");
      }

      setProducts(result.products ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load products."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProducts();
  }, []);

  const filteredProducts = useMemo(() => {
    const query = search.toLowerCase();

    return products.filter((product) =>
      `${product.name} ${product.category ?? ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [products, search]);

  async function addProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");

      const token =
        localStorage.getItem("shopmate_token") ??
        localStorage.getItem("token");

      if (!token) {
        throw new Error(
          "Admin login token not found. Please sign in as an administrator."
        );
      }

      const response = await fetch(`${API_URL}/products`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          stock: Number(form.stock),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to create product");
      }

      setForm({
        name: "",
        description: "",
        price: "",
        image: "",
        category: "",
        stock: "",
      });

      setShowForm(false);
      await loadProducts();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create product."
      );
    } finally {
      setSaving(false);
    }
  }

  const totalStock = products.reduce(
    (sum, product) => sum + product.stock,
    0
  );

  return (
    <section className="panel product-management">
      <div className="panel-header">
        <div>
          <h3>Product Management</h3>
          <p>Manage your products, pricing and inventory.</p>
        </div>

        <button
          className="refresh-button"
          onClick={() => void loadProducts()}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      <div className="product-stats">
        <div className="stat-card">
          <span>Total Products</span>
          <h2>{products.length}</h2>
        </div>

        <div className="stat-card">
          <span>Total Stock</span>
          <h2>{totalStock}</h2>
        </div>

        <div className="stat-card">
          <span>Low Stock</span>
          <h2>
            {products.filter((product) => product.stock < 10).length}
          </h2>
        </div>
      </div>

      <div className="product-toolbar">
        <input
          className="search-input"
          placeholder="Search products or categories..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <button
          className="refresh-button"
          onClick={() => setShowForm(!showForm)}
        >
          {showForm ? "Close Form" : "+ Add Product"}
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {showForm && (
        <form className="product-form" onSubmit={addProduct}>
          <h3>Add New Product</h3>

          <input
            placeholder="Product name"
            required
            value={form.name}
            onChange={(e) =>
              setForm({ ...form, name: e.target.value })
            }
          />

          <textarea
            placeholder="Product description"
            value={form.description}
            onChange={(e) =>
              setForm({ ...form, description: e.target.value })
            }
          />

          <input
            placeholder="Price"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={form.price}
            onChange={(e) =>
              setForm({ ...form, price: e.target.value })
            }
          />

          <input
            placeholder="Image URL"
            type="url"
            value={form.image}
            onChange={(e) =>
              setForm({ ...form, image: e.target.value })
            }
          />

          <input
            placeholder="Category"
            required
            value={form.category}
            onChange={(e) =>
              setForm({ ...form, category: e.target.value })
            }
          />

          <input
            placeholder="Stock quantity"
            type="number"
            min="0"
            step="1"
            required
            value={form.stock}
            onChange={(e) =>
              setForm({ ...form, stock: e.target.value })
            }
          />

          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Product"}
          </button>
        </form>
      )}

      {loading ? (
        <div className="empty-state">Loading products...</div>
      ) : filteredProducts.length === 0 ? (
        <div className="empty-state">No products found.</div>
      ) : (
        <div className="table-wrapper">
          <table className="orders-table">
            <thead>
              <tr>
                <th>PRODUCT</th>
                <th>CATEGORY</th>
                <th>PRICE</th>
                <th>STOCK</th>
                <th>STATUS</th>
              </tr>
            </thead>

            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product.id}>
                  <td>
                    <strong>{product.name}</strong>
                    <small>{product.description}</small>
                  </td>

                  <td>{product.category || "Uncategorized"}</td>

                  <td>{Number(product.price).toFixed(2)}</td>

                  <td>{product.stock}</td>

                  <td>
                    <span
                      className={`status-badge ${
                        product.stock === 0
                          ? "status-cancelled"
                          : product.stock < 10
                            ? "status-pending"
                            : "status-delivered"
                      }`}
                    >
                      {product.stock === 0
                        ? "Out of stock"
                        : product.stock < 10
                          ? "Low stock"
                          : "In stock"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
