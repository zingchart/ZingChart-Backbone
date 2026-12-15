// Karma config: renders the example charts in headless Chrome and compares
// them to reference PNGs with pixelmatch (see test/helpers.js).
//
//   npm test                 compare against test/baselines
//   npm run test:update      (re)write test/baselines from the current render
const fs = require('fs');
const path = require('path');

const UPDATE = !!process.env.UPDATE_BASELINES;
const dir = (...p) => path.join(__dirname, 'test', ...p);

// Tiny karma plugin: lets the browser save PNGs (baselines / diffs) to disk.
function imageSaver() {
  return function(req, res, next) {
    const m = req.url.match(/^\/save\/(baselines|diffs)\/([\w-]+)\.png$/);
    if (req.method !== 'POST' || !m) return next();
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      fs.mkdirSync(dir(m[1]), { recursive: true });
      fs.writeFileSync(dir(m[1], m[2] + '.png'), Buffer.concat(chunks));
      res.statusCode = 204;
      res.end();
    });
  };
}

module.exports = function(config) {
  config.set({
    basePath: '',
    frameworks: ['mocha'],
    plugins: [
      'karma-mocha',
      'karma-chrome-launcher',
      'karma-spec-reporter',
      { 'middleware:imageSaver': ['factory', imageSaver] }
    ],
    beforeMiddleware: ['imageSaver'],
    files: [
      'node_modules/jquery/dist/jquery.min.js',
      'node_modules/underscore/underscore-min.js',
      'node_modules/backbone/backbone-min.js',
      'node_modules/zingchart/zingchart.min.js',
      'lib/backbone.zingchart.extended.js',
      { pattern: 'node_modules/chai/index.js', type: 'module', included: false },
      { pattern: 'node_modules/pixelmatch/index.js', type: 'module', included: false },
      { pattern: 'test/helpers.js', type: 'module', included: false },
      { pattern: 'test/baselines/*.png', included: false, served: true, watched: false },
      { pattern: 'test/*.spec.js', type: 'module' }
    ],
    client: { mocha: { timeout: 20000 }, updateBaselines: UPDATE },
    reporters: ['spec'],
    browsers: ['ChromeHeadlessFixed'],
    customLaunchers: {
      ChromeHeadlessFixed: {
        base: 'ChromeHeadless',
        // fixed viewport + DPR so rendering is identical between runs
        flags: ['--no-sandbox', '--window-size=1000,800', '--force-device-scale-factor=1',
                '--font-render-hinting=none', '--disable-lcd-text']
      }
    },
    singleRun: true
  });
};
