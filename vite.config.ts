import { defineConfig } from 'vite';

// GitHub Pages serves the project at /UPTIME/
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/UPTIME/' : '/',
});
