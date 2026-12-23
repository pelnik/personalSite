import cwTrainer from '../../assets/photos/cw-trainer.jpg?photo';
import zooClicker from '../../assets/photos/zoo-clicker.jpg?photo';
import fitnessFrontEnd from '../../assets/photos/fitness-front-end.jpg?photo';
import fitness2 from '../../assets/photos/fitness-2.jpg?photo';
import scentsFrontEnd from '../../assets/photos/scents-front-end.jpg?photo';
import scents2 from '../../assets/photos/scents-2.jpg?photo';
import scents3 from '../../assets/photos/scents-3.jpg?photo';
import snake from '../../assets/photos/snake.png?photo';
import juiceboxFrontEnd from '../../assets/photos/juicebox-front-end.jpg?photo';
import juicebox2 from '../../assets/photos/juicebox-2.jpg?photo';
import strangersThings from '../../assets/photos/strangers-things.png?photo';
import fitnessBackEnd from '../../assets/photos/fitness-back-end.jpg?photo';
import juiceboxBackEnd from '../../assets/photos/juicebox-back-end.jpg?photo';
import deucesWild from '../../assets/photos/deuces-wild.jpg?photo';

export const portfolio_list = [
  {
    "id": 101,
    "img": [
      {
        photo: cwTrainer,
        "alt": "CW Trainer checked result with marked errors and accuracy history chart"
      }
    ],
    "link": "/cw",
    "external": false,
    "github_link": "https://github.com/pelnik/personalSite",
    "title": "CW Trainer",
    "description": [
      "Learn to copy Morse code by ear with the Koch method. Sign in to practice the letters you miss most and track your accuracy and progress over time."
    ]
  },
  {
    "id": 100,
    "img": [
      {
        photo: zooClicker,
        "alt": "Zoo clicker game screenshot"
      }
    ],
    "link": "/portfolio/ZooClicker/index.html",
    "external": true,
    "github_link": "https://github.com/pelnik/CookieClicker",
    "title": "Zoo Clicker",
    "description": [
      "An interactive game in vanilla JS, HTML, and CSS that lets the      user gain more points as they click. It has a mobile view as      well as a standard desktop view with a seamless responsive      design. The user can buy producers with the currency      they've acquired, generating more clicks, and unlocking      more animals."
    ]
  },
  {
    "id": 98,
    "img": [
      {
        photo: fitnessFrontEnd,
        "alt": "fitness tracker front end screenshot"
      },
      {
        photo: fitness2,
        "alt": "fitness tracker activities"
      }
    ],
    "link": "/fitness",
    "external": false,
    "github_link": "https://github.com/pelnik/FitnessTracker",
    "title": "Fitness Tracker",
    "description": [
      "The front end for our fitness tracker was developed on top of      the API built allowing users to track their own fitness      efforts. The site uses extensive routing to allow the user to      navigate directly to certain pages, like \"create new activity\"      for instance and also implements the Material UI React      framework for icons.",
      "The front end allows the user to use the features described in      the backend section, such as registering a user, logging in,      creating a routine or activity, adding activities to the      routine, editing, and deleting. Register a user and play      around in the site!"
    ]
  },
  {
    "id": 96,
    "img": [
      {
        photo: scentsFrontEnd,
        "alt": "makes scents front end screenshot"
      },
      {
        photo: scents2,
        "alt": "makes scents cart"
      },
      {
        photo: scents3,
        "alt": "makes scents checkout"
      }
    ],
    "link": "/scents",
    "external": true,
    "github_link": "https://github.com/The-Underdogs-2301",
    "title": "Makes Scents",
    "description": [
      "Makes Scents is a full-stack eCommerce, fragrance store with      an Express back end, a React front end, and a fully functional Stripe shopping API implementation (using a test key to avoid actual transactions). I designed the cart and Stripe      functionality on the front end and back end from the bottom      up. The cart allows you to add items from different areas of      the site and dynamically update the cart state, along with      items subtotals and totals.",
      "A PostgreSQL database was used with an Express back end called      through REST APIs using stateless user authentication and      password encryption.",
      "The user can register, login, browse and filter products, add      items to the cart, adjust quantities while adding to the cart      or in the cart itself, and remove items from the cart. Admin      users can update product and user information throughout the      site without needing a developer to update the back end.",
      "PLEASE NOTE: Our app uses a free tier of a platform as a      service site to host our back end. Because of that, it goes to      sleep after a few minutes of inactivity, and it will take a      little while to spin up on first load."
    ]
  },
  {
    "id": 94,
    "img": [
      {
        photo: snake,
        "alt": "snake game screenshot"
      }
    ],
    "link": "/snake",
    "external": false,
    "github_link": "https://github.com/pelnik/arcade",
    "title": "Classic Snake",
    "description": [
      "For desktop browsers only. The classic game coded in vanilla Javascript. The game has      several difficulties, score tracking, and scales to multiple      desktop screen sizes. To run, it features extensive Javascript      DOM interaction as well as event listeners for user input to      update HTML elements and give a seamless game experience. The      game is built for using arrow keys on desktop. Play a few      rounds!"
    ]
  },
  {
    "id": 92,
    "img": [
      {
        photo: juiceboxFrontEnd,
        "alt": "Juicebox front end screenshot"
      },
      {
        photo: juicebox2,
        "alt": "Juicebox front end screenshot"
      }
    ],
    "link": "/juicebox",
    "external": false,
    "github_link": "https://github.com/pelnik/JuiceboxFrontEnd",
    "title": "Juicebox Social",
    "description": [
      "A pair project developing a social media site that implements      the API backend we built, described in the back end section.      We implemented the popular Material UI React framework to      allow for quick implementation of advanced UI features for      form input and other visual components.",
      "The front end allows the user to use the features described in      the backend section, such as registering a user, logging in,      creating a post, editing, and deleting. Register a user and      play around in the site!"
    ]
  },
  {
    "id": 90,
    "img": [
      {
        photo: strangersThings,
        "alt": "Strangers Things screenshot"
      }
    ],
    "link": "/stranger",
    "external": false,
    "github_link": "https://github.com/pelnik/StrangersThings",
    "title": "Stranger's Things: Classified Ads",
    "description": [
      "A pair project in the spirit of Craigslist coded in React      using APIs allowing for user authentication, registration,      making posts, messaging, and more. The site has a responsive      desktop and mobile view, and the ads are posted by my cohort      and anyone else with access to appropriate sites or APIs. The      site also employs routing so users can access sections of the      site directly. Feel free to register a user and experiment      with the persistent posting and messaging capabilities!"
    ]
  },
  {
    "id": 88,
    "img": [
      {
        photo: fitnessBackEnd,
        "alt": "fitness tracker back end screenshot"
      }
    ],
    "link": "/api/fitness/docs",
    "external": false,
    "github_link": "https://github.com/jina366/FitnessTrackerFront",
    "title": "Fitness Tracker API Documentation",
    "description": [
      "We developed a fitness tracker back end that tracks user      routines and activities. You can choose if you want your      routines public, and the API will serve up appropriate      routines whether you are logged in or logged out. The site has      a Postgres database back end and JSON Web Tokens are used for      stateless user authentication.",
      "The REST APIs were built using a test driven development      design where Jest test were provided specifying the needed      capabilities, and the API was built to meet those.",
      "Several features typical of a site of this nature are built      into the API, such as user registration, login, the ability to      see routines and activities with or without authorization,      edit and create routines, and the attachment of activities to      individual routines.",
      "The documentation linked has several cURL commands you can use      to test the API."
    ]
  },
  {
    "id": 86,
    "img": [
      {
        photo: juiceboxBackEnd,
        "alt": "Juicebox back end screenshot"
      }
    ],
    "link": "/api/juicebox/docs",
    "external": false,
    "github_link": "https://github.com/pelnik/juicebox",
    "title": "Juicebox API Documentation",
    "description": [
      "For this pair project, we developed an API for a social media      site using Express. The site has a Postgres database back end      that the server allows communication to through the back end.      JSON Web Tokens are used for stateless user authentication, as      opposed to implementing user sessions and verification for      each user.",
      "Several features typical of a site of this nature are built      into the API, such as user registration, login, the ability to      see posts with or without authorization, edit and create      posts, and the ability to add tags to posts and retrieve posts      by those tags.",
      "The documentation linked has several cURL commands you can use      to test the API."
    ]
  },
  {
    "id": 84,
    "img": [
      {
        photo: deucesWild,
        "alt": "Deuces Wild screenshot"
      }
    ],
    "link": "/portfolio/DeucesWild/index.html",
    "external": true,
    "github_link": "https://github.com/pelnik/Deuces-Wild",
    "title": "Deuces Wild",
    "description": [
      "For desktop computers only. This was my first web development project, inspired by a trip with friends to Las Vegas. This game is coded in vanilla Javascript, HTML, and CSS with copyright free media. It is completely modular,      object based, and it tracks your hand history."
    ]
  }
]
