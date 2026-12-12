import { api } from "./client";

// ==========================================
// CART TYPES
// ==========================================

export interface CartProduct {
  id: string;
  name: string;
  description?: string;
  image?: string;
  price: number;
  category: string;
  stock: number;
}

export interface CartItem {
  id: string;
  cartId: string;
  productId: string;
  quantity: number;
  product: CartProduct;
}

export interface Cart {
  id: string;
  userId: string;
  items: CartItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AddCartItemInput {
  productId: string;
  quantity: number;
}

// ==========================================
// CART SERVICE
// ==========================================

export const cartService = {

  // GET CUSTOMER CART

  async getCart(): Promise<Cart> {
    return api.get<Cart>("/cart");
  },

  // ADD PRODUCT

  async addItem(
    input: AddCartItemInput
  ): Promise<Cart> {

    if (
      !input.productId ||
      !Number.isInteger(input.quantity) ||
      input.quantity < 1
    ) {
      throw new Error("Invalid cart item.");
    }

    return api.post<Cart>(
      "/cart/items",
      input
    );
  },

  // UPDATE CART ITEM

  async updateItem(
    itemId: string,
    quantity: number
  ): Promise<Cart> {

    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error("Invalid quantity.");
    }

    return api.patch<Cart>(
      `/cart/items/${encodeURIComponent(itemId)}`,
      { quantity }
    );
  },

  // REMOVE CART ITEM

  async removeItem(
    itemId: string
  ): Promise<Cart> {

    return api.delete<Cart>(
      `/cart/items/${encodeURIComponent(itemId)}`
    );
  },

  // CLEAR CART

  async clearCart(): Promise<void> {

    await api.delete("/cart");
  },

};
