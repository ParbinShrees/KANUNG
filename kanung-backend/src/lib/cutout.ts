/** One product photo as saved: the original, its background-removed copy and main colour (step 10a). */
export interface ImageInput {
  url: string;
  cutoutUrl: string | null;
  color: string | null;
  useCutout: boolean;
}
