import { useState, useEffect } from "react";

interface Product {
  id: number;
  name: string;
  price: number;
  image: string;
}

interface CartItem extends Product {
  quantity: number;
}

export default function Cart() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const savedCart = localStorage.getItem("shopmate-cart");

    if (savedCart) {
      setCart(JSON.parse(savedCart));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("shopmate-cart", JSON.stringify(cart));
  }, [cart]);

  const addToCart = (product: Product) => {
    setCart((previousCart) => {
      const existing = previousCart.find(
        (item) => item.id === product.id
      );

      if (existing) {
        return previousCart.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...previousCart, { ...product, quantity: 1 }];
    });

    setIsOpen(true);
  };

  const increaseQuantity = (id: number) => {
    setCart((previousCart) =>
      previousCart.map((item) =>
        item.id === id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      )
    );
  };

  const decreaseQuantity = (id: number) => {
    setCart((previousCart) =>
      previousCart
        .map((item) =>
          item.id === id
            ? { ...item, quantity: item.quantity - 1 }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeItem = (id: number) => {
    setCart((previousCart) =>
      previousCart.filter((item) => item.id !== id)
    );
  };

  const totalItems = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const totalPrice = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="rounded-lg border px-4 py-2 font-medium hover:bg-gray-100"
      >
        🛒 Cart ({totalItems})
      </button>

      {isOpen && (
        <div className="absolute right-0 top-14 z-[100] w-80 rounded-xl border bg-white p-5 shadow-2xl sm:w-96">

          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold">Shopping Cart</h2>

            <button
              onClick={() => setIsOpen(false)}
              className="text-xl text-gray-500"
            >
              ✕
            </button>
          </div>

          {cart.length === 0 ? (
            <p className="py-8 text-center text-gray-500">
              Your cart is empty.
            </p>
          ) : (
            <>
              <div className="max-h-80 space-y-4 overflow-y-auto">

                {cart.map((item) => (
                  <div
                    key={item.id}
                    className="flex gap-3 border-b pb-4"
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-16 w-16 rounded-lg object-cover"
                    />

                    <div className="flex-1">
                      <h3 className="font-semibold">{item.name}</h3>

                      <p className="text-blue-600">
                        ${item.price.toFixed(2)}
                      </p>

                      <div className="mt-2 flex items-center gap-3">
                        <button
                          onClick={() => decreaseQuantity(item.id)}
                          className="rounded border px-2"
                        >
                          −
                        </button>

                        <span>{item.quantity}</span>

                        <button
                          onClick={() => increaseQuantity(item.id)}
                          className="rounded border px-2"
                        >
                          +
                        </button>

                        <button
                          onClick={() => removeItem(item.id)}
                          className="ml-auto text-sm text-red-500"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

              </div>

              <div className="mt-5 border-t pt-4">
                <div className="flex justify-between text-lg font-bold">
                  <span>Total:</span>
                  <span className="text-blue-600">
                    ${totalPrice.toFixed(2)}
                  </span>
                </div>

                <button
                  className="mt-4 w-full rounded-lg bg-blue-600 py-3 font-bold text-white hover:bg-blue-700"
                  onClick={() => alert("Checkout will be implemented next!")}
                >
                  Proceed to Checkout
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}