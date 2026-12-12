import { api } from "./client";

export interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  image?: string;
  category: string;
  stock: number;
}

export const productService = {
  async getAll(): Promise<Product[]> {
    const result = await api.get<{
      success: boolean;
      products?: Product[];
      data?: Product[];
    }>("/products");

    return result.products ?? result.data ?? [];
  },

  async getById(id: string): Promise<Product> {
    return api.get<Product>(`/products/${id}`);
  },
};