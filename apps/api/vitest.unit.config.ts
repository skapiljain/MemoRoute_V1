import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/retention-score.test.ts', 'tests/study-material.test.ts', 'tests/spaced-repetition.test.ts'],
  },
})
