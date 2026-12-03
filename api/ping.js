export default async function handler(req, res) {
  try {
    const index = await import('./index.js');
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, exports: Object.keys(index) }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: err?.message, stack: err?.stack }));
  }
}
