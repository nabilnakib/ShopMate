
import { api } from "./client";

export interface Customer {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER";
  createdAt: string;
}

export interface CustomerPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CustomerListResponse {
  success: boolean;
  customers: Customer[];
  pagination: CustomerPagination;
}

export interface CustomerDetailsResponse {
  success: boolean;
  customer: Customer;
}

export const customerService = {
  async getCustomers(
    page = 1,
    limit = 10,
    search = ""
  ): Promise<CustomerListResponse> {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });

    if (search.trim()) {
      params.set("search", search.trim());
    }

    return api.get<CustomerListResponse>(
      `/customers?${params.toString()}`
    );
  },

  async getCustomer(
    id: string
  ): Promise<CustomerDetailsResponse> {
    return api.get<CustomerDetailsResponse>(
      `/customers/${encodeURIComponent(id)}`
    );
  },
};
