// What <Picture> renders: the value of `import x from './a.jpg?photo'`
// (vite-imagetools' picture output, configured in vite.config.mts). Photos
// uploaded through the site later are stored in this same shape.
export type Photo = {
  // A srcset per format. jpeg is missing when only one width was generated:
  // then img.src is the only JPEG.
  sources: Partial<Record<'avif' | 'webp' | 'jpeg', string>>;
  // The largest JPEG, and its size in pixels.
  img: { src: string; w: number; h: number };
};
