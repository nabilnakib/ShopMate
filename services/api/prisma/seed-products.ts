import "dotenv/config";
import bcrypt from "bcryptjs";

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const products = [
  {
    "id": "10000000-0000-4000-8000-000000000001",
    "name": "Studio Wireless Headphones",
    "description": "Quiet the noise. Keep the detail.",
    "price": 89.99,
    "image": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1000&q=85",
    "category": "Audio",
    "stock": 15
  },
  {
    "id": "10000000-0000-4000-8000-000000000002",
    "name": "Pulse Smart Watch",
    "description": "A little more insight, every day.",
    "price": 129.99,
    "image": "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1000&q=85",
    "category": "Wearables",
    "stock": 12
  },
  {
    "id": "10000000-0000-4000-8000-000000000003",
    "name": "Transit Laptop Backpack",
    "description": "Your everyday, thoughtfully carried.",
    "price": 49.99,
    "image": "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1000&q=85",
    "category": "Everyday carry",
    "stock": 20
  },
  {
    "id": "10000000-0000-4000-8000-000000000004",
    "name": "Room Mini Bluetooth Speaker",
    "description": "Big atmosphere. Small footprint.",
    "price": 59.99,
    "image": "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=1000&q=85",
    "category": "Home sound",
    "stock": 8
  },
  {
    "id": "10000000-0000-4000-8000-000000000005",
    "name": "Over-Ear Studio Headphones",
    "description": "Detailed sound for focused days.",
    "price": 109.99,
    "image": "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1000&q=85",
    "category": "Audio",
    "stock": 17
  },
  {
    "id": "10000000-0000-4000-8000-000000000006",
    "name": "Compact Wireless Earbuds",
    "description": "Your soundtrack, wherever the day goes.",
    "price": 69.99,
    "image": "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=1000&q=85",
    "category": "Audio",
    "stock": 25
  },
  {
    "id": "10000000-0000-4000-8000-000000000007",
    "name": "Portable Noise-Cancelling Headphones",
    "description": "A quieter place to think and listen.",
    "price": 149.99,
    "image": "https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=1000&q=85",
    "category": "Audio",
    "stock": 9
  },
  {
    "id": "10000000-0000-4000-8000-000000000008",
    "name": "Classic Turntable",
    "description": "Bring a little ritual back to listening.",
    "price": 179.99,
    "image": "https://images.unsplash.com/photo-1693170342058-389bc93cbd7c?auto=format&fit=crop&w=1000&q=85",
    "category": "Audio",
    "stock": 6
  },
  {
    "id": "10000000-0000-4000-8000-000000000009",
    "name": "Sport Smartwatch",
    "description": "Keep your movement in view.",
    "price": 99.99,
    "image": "https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=1000&q=85",
    "category": "Wearables",
    "stock": 14
  },
  {
    "id": "10000000-0000-4000-8000-000000000010",
    "name": "Minimal Digital Watch",
    "description": "A clean look that keeps good time.",
    "price": 54.99,
    "image": "https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1000&q=85",
    "category": "Wearables",
    "stock": 22
  },
  {
    "id": "10000000-0000-4000-8000-000000000011",
    "name": "Fitness Band",
    "description": "Small details. Useful daily insights.",
    "price": 39.99,
    "image": "https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?auto=format&fit=crop&w=1000&q=85",
    "category": "Wearables",
    "stock": 31
  },
  {
    "id": "10000000-0000-4000-8000-000000000012",
    "name": "Everyday Analog Watch",
    "description": "A considered classic for every day.",
    "price": 119.99,
    "image": "https://images.unsplash.com/photo-1524592094714-0f0654e20314?auto=format&fit=crop&w=1000&q=85",
    "category": "Wearables",
    "stock": 11
  },
  {
    "id": "10000000-0000-4000-8000-000000000013",
    "name": "Canvas Weekender Bag",
    "description": "Room for the plans you have not made yet.",
    "price": 64.99,
    "image": "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1000&q=85",
    "category": "Everyday carry",
    "stock": 13
  },
  {
    "id": "10000000-0000-4000-8000-000000000014",
    "name": "Slim Laptop Sleeve",
    "description": "A little protection for your daily carry.",
    "price": 29.99,
    "image": "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1000&q=85",
    "category": "Everyday carry",
    "stock": 28
  },
  {
    "id": "10000000-0000-4000-8000-000000000015",
    "name": "Travel Organizer Pouch",
    "description": "Keep the small things in their place.",
    "price": 19.99,
    "image": "https://images.unsplash.com/photo-1622560480654-d96214fdc887?auto=format&fit=crop&w=1000&q=85",
    "category": "Everyday carry",
    "stock": 35
  },
  {
    "id": "10000000-0000-4000-8000-000000000016",
    "name": "Everyday Crossbody Bag",
    "description": "Hands-free, uncomplicated and ready to move.",
    "price": 44.99,
    "image": "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1000&q=85",
    "category": "Everyday carry",
    "stock": 18
  },
  {
    "id": "10000000-0000-4000-8000-000000000017",
    "name": "Ceramic Table Lamp",
    "description": "A softer light for slower evenings.",
    "price": 74.99,
    "image": "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1000&q=85",
    "category": "Home sound",
    "stock": 10
  },
  {
    "id": "10000000-0000-4000-8000-000000000018",
    "name": "Portable Bluetooth Speaker",
    "description": "Take the good sound outside.",
    "price": 79.99,
    "image": "https://images.unsplash.com/photo-1665672630460-fe10b74f4989?auto=format&fit=crop&w=1000&q=85",
    "category": "Home sound",
    "stock": 16
  },
  {
    "id": "10000000-0000-4000-8000-000000000019",
    "name": "Minimal Desk Clock",
    "description": "A quieter way to keep track of time.",
    "price": 34.99,
    "image": "https://images.unsplash.com/photo-1501139083538-0139583c060f?auto=format&fit=crop&w=1000&q=85",
    "category": "Home sound",
    "stock": 21
  },
  {
    "id": "10000000-0000-4000-8000-000000000020",
    "name": "Pour-Over Coffee Set",
    "description": "Make the first cup a good one.",
    "price": 42.99,
    "image": "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1000&q=85",
    "category": "Home sound",
    "stock": 19
  },
  {
    "id": "10000000-0000-4000-8000-000000000021",
    "name": "Wireless Charging Stand",
    "description": "A tidy place to power down and recharge.",
    "price": 24.99,
    "image": "https://img.drz.lazcdn.com/static/bd/p/e5949406654f575278c3984d9bff4cd3.png_720x720q80.png",
    "category": "Home sound",
    "stock": 26
  },
  {
    "id": "10000000-0000-4000-8000-000000000022",
    "name": "Soft Ambient Table Speaker",
    "description": "Sound and atmosphere in one small object.",
    "price": 89.99,
    "image": "https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=1000&q=85",
    "category": "Home sound",
    "stock": 7
  },
  {
    "id": "10000000-0000-4000-8000-000000000023",
    "name": "Overnight Travel Backpack",
    "description": "Carry the essentials without the bulk.",
    "price": 74.99,
    "image": "https://images.unsplash.com/photo-1565026057447-bc90a3dceb87?auto=format&fit=crop&w=1000&q=85",
    "category": "Everyday carry",
    "stock": 12
  },
  {
    "id": "10000000-0000-4000-8000-000000000024",
    "name": "Wireless On-Ear Headphones",
    "description": "Lightweight comfort for long listening.",
    "price": 59.99,
    "image": "https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=1000&q=85",
    "category": "Audio",
    "stock": 23
  }
];

const seedCategories = [
  "Electronics", "Accessories", "Clothing", "Books", "Home & Kitchen",
  "Beauty & Personal Care", "Sports & Outdoors", "Toys & Games",
  "Office Supplies", "Pet Supplies",
];

const generatedProducts = Array.from({ length: 1000 }, (_, index) => {
  const number = index + 1;
  const category = seedCategories[index % seedCategories.length];
  return {
    id: `10000000-0000-4000-8000-${String(number + 100).padStart(12, "0")}`,
    name: `${category} Essentials ${String(number).padStart(4, "0")}`,
    description: `ShopMate ${category.toLowerCase()} product sample ${number}. Generated deterministic catalog data for development and workflow testing.`,
    price: Number((5 + ((number * 37) % 199500) / 100).toFixed(2)),
    image: "https://placehold.co/600x600?text=ShopMate",
    category,
    stock: (number * 13) % 100,
  };
});

async function main() {
  console.log("Starting ShopMate product seeding...");
  const catalog = [...products, ...generatedProducts];

  for (const product of catalog) {
    await prisma.product.upsert({
      where: { id: product.id },
      update: product,
      create: product,
    });

    console.log(`Added: ${product.name}`);
  }

  // Single default warehouse keeps the multi-location inventory ledger usable immediately.
  const defaultWarehouse = await prisma.warehouse.upsert({
    where: { code: "DHAKA-MAIN" },
    update: { name: "Dhaka Main Warehouse", isPrimary: true, active: true },
    create: { code: "DHAKA-MAIN", name: "Dhaka Main Warehouse", city: "Dhaka", country: "Bangladesh", isPrimary: true },
  });
  for (const product of catalog) {
    await prisma.inventoryLevel.upsert({
      where: { productId_warehouseId: { productId: product.id, warehouseId: defaultWarehouse.id } },
      update: { onHand: product.stock },
      create: { productId: product.id, warehouseId: defaultWarehouse.id, onHand: product.stock },
    });
  }
  const shippingDefaults = [
    { code: "STANDARD", name: "Standard Delivery", minDays: 3, maxDays: 5, basePrice: 60 },
    { code: "EXPRESS", name: "Express Delivery", minDays: 1, maxDays: 2, basePrice: 120 },
    { code: "PICKUP", name: "Store Pickup", minDays: 0, maxDays: 1, basePrice: 0 },
  ];
  for (const method of shippingDefaults) {
    await prisma.shippingMethod.upsert({ where: { code: method.code }, update: method, create: method });
  }

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword && adminPassword.length >= 12) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: {},
      create: { name: "ShopMate Administrator", email: adminEmail, password: passwordHash, role: "ADMIN" },
    });
    console.log(`Development admin account ensured: ${adminEmail}`);
  } else {
    console.warn("ADMIN_EMAIL/ADMIN_PASSWORD not set (or password shorter than 12); no admin account created.");
  }

  console.log(`Product seeding completed successfully: ${catalog.length} products available.`);
}

main()
  .catch((error) => {
    console.error("Product seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
