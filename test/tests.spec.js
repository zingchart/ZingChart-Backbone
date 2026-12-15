// Visual regression tests mirroring the pages in /examples.
import { expect, makeContainer, cleanup, whenRendered, settle, expectMatchesBaseline } from './helpers.js';

const ID = 'chartDiv';
const DATA = [[3, 2, 3, 3, 9], [1, 2, 3, 4, 5]];
const PIE = {
  type: 'pie',
  series: [
    { text: 'Apples', values: [5] },
    { text: 'Oranges', values: [8] },
    { text: 'Bananas', values: [22] }
  ]
};
// Same shape as the random data generated in examples/chart_demo.html, but fixed.
const series = n => Array.from({ length: 3 }, (_, i) =>
  Array.from({ length: 15 }, (_, j) => ((i + 1) * 17 + j * 7) % 100 + 1));

// No animation so screenshots are deterministic.
const still = json => Object.assign({ plot: { animation: { effect: 0, speed: 1 } } }, json);

async function mount(modelAttrs, { extended = false } = {}) {
  makeContainer(ID);
  const model = new ZingChart.ZingChartModel(modelAttrs);
  const view = new ZingChart.ZingChartView({ model, el: $('#' + ID) });
  await whenRendered(ID, () => view.render());
  return { model, view, el: document.getElementById(ID) };
}

describe('Backbone.ZingChart examples', function() {
  afterEach(() => cleanup(ID));

  describe('chart_demo.html (data array)', function() {
    it('renders the default chart from model data', async function() {
      const { el } = await mount({ data: DATA, width: 500, height: 400, json: still({ type: 'bar' }) });
      await expectMatchesBaseline(el, 'demo-data-initial');
    });

    it('updates when model "data" changes', async function() {
      const { model, el } = await mount({ data: DATA, width: 500, height: 400, json: still({ type: 'bar' }) });
      model.set('data', series());
      await settle();
      await expectMatchesBaseline(el, 'demo-data-changed');
    });

    it('updates when model "json" changes', async function() {
      const { model, el } = await mount({ data: DATA, width: 500, height: 400, json: still({ type: 'bar' }) });
      model.set('json', still({
        type: 'area',
        series: series().map((values, i) => ({ values, backgroundColor: ['red', 'green', 'blue'][i], lineColor: ['red', 'green', 'blue'][i] }))
      }));
      await settle();
      await expectMatchesBaseline(el, 'demo-json-changed');
    });

    it('exec("addplot") adds a series', async function() {
      const { view, el } = await mount({ data: DATA, width: 500, height: 400, json: still({ type: 'line' }) });
      view.exec('addplot', { data: { values: series()[0] } });
      await settle();
      await expectMatchesBaseline(el, 'demo-addplot');
    });

    it('legend toggle (getdata + set json) shows a legend', async function() {
      const { model, view, el } = await mount({ data: DATA, width: 500, height: 400, json: still({ type: 'line' }) });
      let graph = view.exec('getdata');
      if (graph.graphset) graph = graph.graphset[0];
      graph.legend = {};
      model.set('json', graph);
      await settle();
      await expectMatchesBaseline(el, 'demo-legend');
    });
  });

  describe('chart_demo_json.html (full JSON)', function() {
    it('renders a pie chart from JSON', async function() {
      const { el } = await mount({ json: still(PIE) });
      await expectMatchesBaseline(el, 'json-pie');
    });

    it('accepts JSON passed as a string', async function() {
      const { el } = await mount({ json: JSON.stringify(still(PIE)) });
      await expectMatchesBaseline(el, 'json-pie');
    });

    it('unwraps a single-item graphset', async function() {
      const { el } = await mount({ json: { graphset: [still(PIE)] } });
      await expectMatchesBaseline(el, 'json-pie');
    });
  });

  describe('chart_demo_extended.html (individual API methods)', function() {
    it('exposes API methods on the view', async function() {
      const { view } = await mount({ data: DATA, width: 500, height: 400 });
      expect(view.addPlot).to.be.a('function');
      expect(view.exec).to.be.a('function');
    });

    it('addPlot() adds a series', async function() {
      const { view, el } = await mount({ data: DATA, width: 500, height: 400, json: still({ type: 'line' }) });
      view.addPlot({ data: { values: series()[0] } });
      await settle();
      await expectMatchesBaseline(el, 'demo-addplot');
    });
  });
});
