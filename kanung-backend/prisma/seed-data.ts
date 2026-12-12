import type { Gender, ProductStatus } from "@prisma/client";

// Sample data for local development. Plain data only, so tests can check it without a database.

/** Converts rupees to paisa, the unit prices are stored in. */
export const rupees = (amount: number): number => Math.round(amount * 100);

const COLOR_CODES: Record<string, string> = {
  Black: "BLK",
  White: "WHT",
  Blue: "BLU",
  Red: "RED",
  Green: "GRN",
  Maroon: "MRN",
};

/** Builds a variant SKU such as `KAN-000001-M-BLK`. */
export function variantSku(productCode: string, size: string, color: string): string {
  const colorCode = COLOR_CODES[color];
  if (!colorCode) throw new Error(`No color code for "${color}". Add it to COLOR_CODES.`);
  return `${productCode}-${size}-${colorCode}`.toUpperCase();
}

export interface CategorySeed {
  slug: string;
  name: string;
  parentSlug?: string;
}

// Parents are listed before their children.
export const seedCategories: CategorySeed[] = [
  { slug: "men", name: "Men" },
  { slug: "women", name: "Women" },
  { slug: "kids", name: "Kids" },
  { slug: "men-t-shirts", name: "T-Shirts", parentSlug: "men" },
  { slug: "men-jeans", name: "Jeans", parentSlug: "men" },
  { slug: "women-dresses", name: "Dresses", parentSlug: "women" },
  { slug: "women-kurtas", name: "Kurtas", parentSlug: "women" },
  { slug: "kids-t-shirts", name: "T-Shirts", parentSlug: "kids" },
];

interface VariantInput {
  size: string;
  color: string;
  costPrice: number; // paisa
  stock: number; // opening stock
  price?: number; // paisa, overrides the product's base price
  barcode?: string;
  lowStockThreshold?: number;
}

export interface VariantSeed extends VariantInput {
  sku: string;
}

export interface ProductSeed {
  productCode: string;
  name: string;
  slug: string;
  brand: string;
  categorySlug: string;
  description: string;
  gender: Gender;
  material: string;
  basePrice: number; // paisa
  status: ProductStatus;
  variants: VariantSeed[];
}

/** One color in several sizes: `{ S: 4, M: 10 }` gives the opening stock per size. */
function sizes(color: string, costPrice: number, stockBySize: Record<string, number>): VariantInput[] {
  return Object.entries(stockBySize).map(([size, stock]) => ({ size, color, costPrice, stock }));
}

const products: Array<Omit<ProductSeed, "variants"> & { variants: VariantInput[] }> = [
  {
    productCode: "KAN-000001",
    name: "Black T-Shirt",
    slug: "black-t-shirt",
    brand: "Kanung Basics",
    categorySlug: "men-t-shirts",
    description: "Everyday crew-neck T-shirt in soft combed cotton.",
    gender: "MEN",
    material: "100% cotton, 180 gsm",
    basePrice: rupees(999),
    status: "ACTIVE",
    // S is out of stock and XL is below the low-stock threshold, to show both states.
    variants: sizes("Black", rupees(520), { S: 0, M: 14, L: 9, XL: 3 }).map((variant, index) => ({
      ...variant,
      barcode: `980100000000${index + 1}`,
    })),
  },
  {
    // Same name as KAN-000001 but a different product (Task 5): the code tells them apart.
    productCode: "KAN-000002",
    name: "Black T-Shirt",
    slug: "black-t-shirt-2",
    brand: "Everest Wear",
    categorySlug: "men-t-shirts",
    description: "Heavyweight T-shirt in organic cotton with a relaxed fit.",
    gender: "MEN",
    material: "100% organic cotton, 240 gsm",
    basePrice: rupees(1499),
    status: "ACTIVE",
    variants: sizes("Black", rupees(800), { M: 6, L: 6 }),
  },
  {
    productCode: "KAN-000003",
    name: "Slim Fit Jeans",
    slug: "slim-fit-jeans",
    brand: "Kanung Denim",
    categorySlug: "men-jeans",
    description: "Slim fit jeans in stretch denim.",
    gender: "MEN",
    material: "98% cotton, 2% elastane",
    basePrice: rupees(2999),
    status: "ACTIVE",
    variants: [
      ...sizes("Blue", rupees(1600), { "30": 5, "32": 8, "34": 4 }),
      // Black costs more than the base price, to show a per-variant price override.
      ...sizes("Black", rupees(1700), { "30": 2, "32": 6, "34": 0 }).map((variant) => ({ ...variant, price: rupees(3199) })),
    ],
  },
  {
    productCode: "KAN-000004",
    name: "Floral Summer Dress",
    slug: "floral-summer-dress",
    brand: "Kanung",
    categorySlug: "women-dresses",
    description: "Knee-length dress with a floral print and short sleeves.",
    gender: "WOMEN",
    material: "100% rayon",
    basePrice: rupees(2499),
    status: "ACTIVE",
    variants: [...sizes("Red", rupees(1300), { S: 4, M: 7, L: 2 }), ...sizes("Blue", rupees(1300), { S: 3, M: 5, L: 5 })],
  },
  {
    productCode: "KAN-000005",
    name: "Cotton Kurta Set",
    slug: "cotton-kurta-set",
    brand: "Kanung",
    categorySlug: "women-kurtas",
    description: "Kurta with matching trousers and dupatta.",
    gender: "WOMEN",
    material: "100% cotton",
    basePrice: rupees(3499),
    status: "ACTIVE",
    variants: [...sizes("Green", rupees(1900), { S: 3, M: 6, L: 4 }), ...sizes("Maroon", rupees(1900), { S: 2, M: 5, L: 3 })],
  },
  {
    // A draft, so the storefront can show that drafts stay hidden.
    productCode: "KAN-000006",
    name: "Kids Graphic Tee",
    slug: "kids-graphic-tee",
    brand: "Kanung Kids",
    categorySlug: "kids-t-shirts",
    description: "Soft cotton T-shirt with a printed mountain graphic.",
    gender: "KIDS",
    material: "100% cotton",
    basePrice: rupees(699),
    status: "DRAFT",
    variants: sizes("White", rupees(350), { "4-5Y": 10, "6-7Y": 10 }),
  },
];

export const seedProducts: ProductSeed[] = products.map((product) => ({
  ...product,
  variants: product.variants.map((variant) => ({
    ...variant,
    sku: variantSku(product.productCode, variant.size, variant.color),
  })),
}));

// The theme the site falls back to. The admin edits it in Task 10.
export const defaultTheme = {
  name: "Default",
  isDefault: true,
  isActive: false,
  colors: {
    primary: "#1F2A44",
    secondary: "#E9E4DA",
    accent: "#A4472A",
    background: "#FAF8F4",
    text: "#1C1C1C",
    heading: "#111111",
    buttonBg: "#1F2A44",
    buttonText: "#FFFFFF",
  },
  fonts: {
    heading: "Georgia, 'Times New Roman', serif",
    body: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
  layout: [
    { type: "hero", title: "KANUNG", subtitle: "Clothing for every day", ctaLabel: "Shop now", ctaLink: "/products" },
    { type: "categoryGrid", title: "Shop by category", categorySlugs: ["men", "women", "kids"] },
    { type: "featuredProducts", title: "Featured", productCodes: ["KAN-000002", "KAN-000004", "KAN-000005"] },
    { type: "newArrivals", title: "New arrivals", limit: 8 },
  ],
};
