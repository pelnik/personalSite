import React from 'react';
import type { Photo } from './photo';

type PictureProps = {
  photo: Photo;
  alt: string;
  // How wide the image is shown, as a sizes attribute.
  sizes: string;
  loading: 'eager' | 'lazy';
  className?: string;
};

function Picture({ photo, alt, sizes, loading, className }: PictureProps) {
  const { sources, img } = photo;
  return (
    <picture className="photo">
      {sources.avif && <source type="image/avif" srcSet={sources.avif} sizes={sizes} />}
      {sources.webp && <source type="image/webp" srcSet={sources.webp} sizes={sizes} />}
      <img
        src={img.src}
        srcSet={sources.jpeg}
        sizes={sources.jpeg ? sizes : undefined}
        width={img.w}
        height={img.h}
        alt={alt}
        loading={loading}
        decoding="async"
        className={className}
      />
    </picture>
  );
}

export default Picture;
