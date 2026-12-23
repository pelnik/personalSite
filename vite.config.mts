import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, runnerImport, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { imagetools } from 'vite-imagetools';

function gitCommit() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

process.env.VITE_BUILD_COMMIT ??= gitCommit();
process.env.VITE_BUILD_TIME ??= new Date().toISOString();

// Serves /llms.txt from src/llms.txt, with {{LINKS}} replaced by the links in
// src/components/Utilities/stats_links.ts, so adding a link is a one-file edit.
// The links module is loaded through Vite rather than imported here, so the
// config doesn't depend on app code (and dev picks up edits without a restart).
function llmsTxt(): Plugin {
  const render = async () => {
    const template = readFileSync(new URL('./src/llms.txt', import.meta.url), 'utf8');
    if (!template.includes('{{LINKS}}')) {
      throw new Error('src/llms.txt must contain {{LINKS}}');
    }
    const { module } = await runnerImport<typeof import('./src/components/Utilities/stats_links')>(
      './src/components/Utilities/stats_links.ts',
      { configFile: false }
    );
    return template.replace('{{LINKS}}', module.llmsLinkSections().trimEnd());
  };
  return {
    name: 'llms-txt',
    configureServer(server) {
      server.middlewares.use('/llms.txt', async (_req, res, next) => {
        try {
          const text = await render();
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(text);
        } catch (error) {
          next(error);
        }
      });
    },
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: await render() });
    },
  };
}

// Widths generated for each `?photo` import. 1920 covers the widest
// carousel image on a 2x display; widths at or above the source's own are
// skipped (sharp never enlarges), and the source width is added instead.
const PHOTO_WIDTHS = [480, 960, 1440, 1920];

// `import x from './a.jpg?photo'` gives a Photo (src/components/Utilities/photo.ts):
// a srcset per format, plus the largest JPEG as the fallback.
function photos() {
  return imagetools({
    defaultDirectives: async (url, metadata) => {
      if (!url.searchParams.has('photo')) return new URLSearchParams();
      const { width } = await metadata();
      if (!width) throw new Error(`${url.pathname}: can't read the image's width`);
      const widths = PHOTO_WIDTHS.filter((w) => w < width);
      if (width <= PHOTO_WIDTHS[PHOTO_WIDTHS.length - 1]) widths.push(width);
      return new URLSearchParams({
        w: widths.join(';'),
        format: 'avif;webp;jpg',
        as: 'picture',
      });
    },
  });
}

export default defineConfig({
  plugins: [photos(), react(), llmsTxt()],
  build: {
    // server.js serves build/, and CI deploys it.
    outDir: 'build',
  },
  server: {
    // Express runs on 3000 in development (npm run dev starts both).
    port: 3001,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        // Pages like /api/fitness/docs are SPA routes. Serve them from Vite
        // instead of proxying, or Express answers with the production build.
        bypass: (req) => (req.headers.accept?.includes('text/html') ? '/index.html' : undefined),
      },
    },
  },
});
