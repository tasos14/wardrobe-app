module.exports = (api) => ({
  presets: ['babel-preset-expo'],
  plugins: api.env('test') ? ['@babel/plugin-transform-dynamic-import'] : [],
});
