import React from 'react';
import { Picture } from '..';

// Cards are grid columns of minmax(400px, 1fr) inside 15% side padding:
// one column (image about 70vw) until the viewport is about 1230px wide,
// then two or more columns whose images are at most about 590px.
//
// Capped at the photo's own width: the browser takes an image's natural size
// from `sizes`, and the carousel's height follows it. Without the cap, a small
// screenshot would be laid out as if it were 600px wide.
const carouselSizes = ({ img }) =>
  `(max-width: 1230px) min(70vw, ${img.w}px), min(600px, ${img.w}px)`;

function ProjectImages({ project, projectWidth, imageRef, images }) {
  return (
    <div className="img-container">
      <div className="img-scrolling">
        {images.map((image, idx) => {
          return (
            <div
              className="individual-image"
              key={idx}
              style={{
                width: projectWidth,
              }}
              ref={(node) => {
                const map = imageRef.current;
                if (node) {
                  map.set(idx, node);
                } else {
                  map.delete(idx);
                }
              }}
            >
              <Picture
                photo={image.photo}
                alt={image.alt}
                sizes={carouselSizes(image.photo)}
                loading="eager"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ProjectImages;
