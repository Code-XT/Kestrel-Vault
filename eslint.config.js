// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['node_modules/*', 'android/*', 'ios/*', '.expo/*', 'dist/*', 'coverage/*'],
  },
  {
    files: ['test/**/*.js', 'jest.config.js', 'babel.config.js', 'eslint.config.js'],
    languageOptions: { globals: { require: 'readonly', module: 'writable' } },
  },
]);
