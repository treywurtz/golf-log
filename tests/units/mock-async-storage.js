const m = {}; module.exports = { __esModule: true, default: { getItem: async (k) => m[k] ?? null, setItem: async (k, v) => { m[k] = v; } } };
