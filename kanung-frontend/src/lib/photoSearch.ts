// "Find by photo" in Point of sale (step 25): photo fingerprints as the server keeps them, and the closest products to a picture.

/** A fingerprint as the server keeps it: 768 numbers of one byte each, as base64 (1,024 characters). */
export function packPrint(v: Float32Array): string {
  const max = Math.max(...v.map(Math.abs)) || 1;
  const bytes = Uint8Array.from(v, (x) => Math.round((x / max) * 127) & 0xff);
  return btoa(String.fromCharCode(...bytes));
}

export function unpackPrint(text: string): Float32Array {
  const v = Float32Array.from(atob(text), (c) => (c.charCodeAt(0) << 24) >> 24); // bytes back to -127…127
  const length = Math.hypot(...v) || 1;
  return v.map((x) => x / length);
}

/** The `count` products whose closest photo is most like the picture, closest first; a product counts once. */
export function closestProducts<T extends { photos: { vector: Float32Array }[] }>(picture: Float32Array, products: T[], count = 5): T[] {
  const length = Math.hypot(...picture) || 1;
  const likeness = (v: Float32Array) => v.reduce((sum, x, i) => sum + x * picture[i], 0) / length;
  return products
    .map((product) => ({ product, best: Math.max(...product.photos.map((p) => likeness(p.vector))) }))
    .sort((a, b) => b.best - a.best)
    .slice(0, count)
    .map((r) => r.product);
}
