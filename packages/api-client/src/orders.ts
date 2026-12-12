
import { api } from "./client";

export type OrderStatus =
  | "PENDING"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderItem {
  id: string;
  productId: string;
  quantity: number;
  price: number;
  product?: {
    id: string;
    name: string;
    image?: string | null;
  };
}

export interface Order {
  id: string;
  orderNumber?: string;
  userId: string;
  customerName?: string | null;
  customerEmail?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  postalCode?: string | null;
  paymentMethod?: string;
  payments?: { provider: string; status: string; amount: number; currency: string; paidAt?: string | null }[];
  notes?: string | null;
  total: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt?: string;
  user?: {
    id: string;
    name: string;
    email: string;
  };
  items?: OrderItem[];
  shipments?: {
    id: string;
    carrier: string;
    trackingNumber: string;
    status: string;
    events?: { id: string; status: string; description: string; location?: string | null; createdAt: string }[];
  }[];
}

export interface CreateOrderInput {
  items: {
    productId: string;
    quantity: number;
  }[];
  customerName: string;
  customerEmail: string;
  phone: string;
  address: string;
  city?: string;
  postalCode?: string;
  paymentMethod?: "CASH_ON_DELIVERY" | "ONLINE_PAYMENT";
  notes?: string;
}

export interface UpdateOrderStatusInput {
  status: OrderStatus;
}

export interface OrderResponse {
  success: boolean;
  message?: string;
  order: Order;
}

export interface OrdersResponse {
  success: boolean;
  count?: number;
  orders: Order[];
}

export const orderService = {
  // Create an order
  async create(input: CreateOrderInput): Promise<OrderResponse> {
    return api.post<OrderResponse>("/orders", input);
  },

  // Get orders belonging to the logged-in customer
  async getMyOrders(): Promise<OrdersResponse> {
    return api.get<OrdersResponse>("/orders/my-orders");
  },

  // Get ALL orders (ADMIN ONLY)
  async getAllOrders(): Promise<OrdersResponse> {
    return api.get<OrdersResponse>("/orders");
  },

  // Get one order
  async getById(
    id: string
  ): Promise<{ success: boolean; order: Order }> {
    return api.get<{ success: boolean; order: Order }>(
      `/orders/${id}`
    );
  },

  // Update order status (ADMIN ONLY)
  async updateStatus(
    id: string,
    input: UpdateOrderStatusInput
  ): Promise<OrderResponse> {
    return api.patch<OrderResponse>(
      `/orders/${id}/status`,
      input
    );
  },
};
