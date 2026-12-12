export interface Product {
  id: number;
  name: string;
  category: string;
  price: number;
  originalPrice: number;
  rating: number;
  image: string;
  description: string;
  inStock: boolean;
}

export const products: Product[] = [
  {
    id: 1,
    name: "Wireless Headphones",
    category: "Electronics",
    price: 2499,
    originalPrice: 3499,
    rating: 4.8,
    image: "https://placehold.co/400x400?text=Headphones",
    description: "Premium wireless headphones with high-quality sound.",
    inStock: true,
  },
  {
    id: 2,
    name: "Smart Watch",
    category: "Electronics",
    price: 3999,
    originalPrice: 4999,
    rating: 4.6,
    image: "https://placehold.co/400x400?text=Smart+Watch",
    description: "Modern smartwatch with fitness tracking features.",
    inStock: true,
  },
  {
    id: 3,
    name: "Running Shoes",
    category: "Fashion",
    price: 2199,
    originalPrice: 2999,
    rating: 4.7,
    image: "https://placehold.co/400x400?text=Shoes",
    description: "Comfortable running shoes for everyday use.",
    inStock: true,
  },
  {
    id: 4,
    name: "Travel Backpack",
    category: "Accessories",
    price: 1599,
    originalPrice: 1999,
    rating: 4.5,
    image: "https://placehold.co/400x400?text=Backpack",
    description: "Durable backpack with spacious storage.",
    inStock: true,
  },
  {
    id: 5,
    name: "Mechanical Keyboard",
    category: "Electronics",
    price: 3299,
    originalPrice: 3999,
    rating: 4.9,
    image: "https://placehold.co/400x400?text=Keyboard",
    description: "Mechanical keyboard designed for productivity.",
    inStock: true,
  },
  {
    id: 6,
    name: "Sunglasses",
    category: "Fashion",
    price: 999,
    originalPrice: 1499,
    rating: 4.4,
    image: "https://placehold.co/400x400?text=Sunglasses",
    description: "Stylish sunglasses for everyday wear.",
    inStock: true,
  },
];