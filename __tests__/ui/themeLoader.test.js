// __tests__/ui/themeLoader.test.js — applyTheme 把规范 token/font/faction 注入 :root 并 set 标题。
// Jest node 环境（无 jsdom）：按本仓约定手工注入 document 桩。
function makeDocStub() {
  const props = {};
  const stub = {
    documentElement: { style: { setProperty: (k, v) => { props[k] = v; } } },
    title: '',
  };
  return { props, stub };
}

const THEME = {
  meta: { id: 'x', title: 'TITLE X', version: 'v1' },
  tokens: { '--bg-0': '#111', '--accent': '#abc' },
  fonts: { '--font-title': 'Impact', '--font-body': 'Arial' },
  factions: { warrior: '#E8A13A', verdant: '#3AA85A' },
};

const LOADER = '../../framework/ui/shell/themeLoader.mjs';

describe('applyTheme', () => {
  let props;
  beforeEach(() => {
    const d = makeDocStub();
    props = d.props;
    global.document = d.stub;
  });
  afterEach(() => { delete global.document; });

  test('sets every color token onto :root', async () => {
    const { applyTheme } = await import(LOADER);
    applyTheme(THEME);
    expect(props['--bg-0']).toBe('#111');
    expect(props['--accent']).toBe('#abc');
  });

  test('sets font variables', async () => {
    const { applyTheme } = await import(LOADER);
    applyTheme(THEME);
    expect(props['--font-title']).toBe('Impact');
    expect(props['--font-body']).toBe('Arial');
  });

  test('sets --faction-<id> for each faction', async () => {
    const { applyTheme } = await import(LOADER);
    applyTheme(THEME);
    expect(props['--faction-warrior']).toBe('#E8A13A');
    expect(props['--faction-verdant']).toBe('#3AA85A');
  });

  test('sets document.title from meta.title', async () => {
    const { applyTheme } = await import(LOADER);
    applyTheme(THEME);
    expect(global.document.title).toBe('TITLE X');
  });

  test('does not throw when fonts and factions are absent', async () => {
    const { applyTheme } = await import(LOADER);
    expect(() => applyTheme({ meta: { title: 'T' }, tokens: { '--bg-0': '#000' } })).not.toThrow();
    expect(props['--bg-0']).toBe('#000');
    expect(global.document.title).toBe('T');
  });
});
