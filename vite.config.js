import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin.html'),
        team: resolve(__dirname, 'team.html'),
        messages: resolve(__dirname, 'messages.html'),
        user: resolve(__dirname, 'user.html')
      }
    }
  }
});
