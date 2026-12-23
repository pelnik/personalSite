import React from 'react';
import { Picture } from '..';
import personalPic from '../../assets/photos/personal-pic.jpg?photo';

function HomeAbout() {
  return (
    <div id="about-parent">
      <div id="about-pic-flex">
        <Picture
          photo={personalPic}
          alt="Matt Pelnik"
          sizes="(min-width: 2000px) 10vw, 200px"
          loading="eager"
          className="personal-pic"
        />
        <p className="about-text">
          Hi, thank you for visiting my site! I’m Matt, a Data Analyst using
          Databricks, Python, and Spark to detect provider fraud for Medicare.
          This is my personal site. Feel free to look around!
        </p>
      </div>
    </div>
  );
}

export default HomeAbout;
