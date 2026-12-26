import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js'],
    // Default for storefront code; script tests opt into Node with a file comment.
    environment: 'happy-dom',
    // One worker, files run one after another.
    maxWorkers: 1,
    fileParallelism: false,
  },
});
