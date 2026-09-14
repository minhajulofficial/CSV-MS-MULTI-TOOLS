// POST /api/raster-eps — EPS/AI -> JPEG preview via Ghostscript
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);

function hasGs() {
  try { require('child_process').execSync('which gs', { stdio: 'ignore' }); return true; } catch { return false; }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch {} }
  const b64 = body?.data;
  const dpi = Math.min(300, Math.max(72, Number(body?.dpi) || 150));
  if (!b64 || b64.length < 100) return res.status(400).json({ error: 'Missing base64 data' });
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > 50 * 1024 * 1024) return res.status(413).json({ error: 'File too large' });
  if (!hasGs()) return res.status(501).json({ error: 'Ghostscript not available' });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eps-'));
  const inPath = path.join(tmpDir, 'in.eps');
  const outPath = path.join(tmpDir, 'out.jpg');
  try {
    fs.writeFileSync(inPath, buf);
    await execFileAsync('gs', ['-dSAFER','-dBATCH','-dNOPAUSE','-dEPSCrop',`-r${dpi}`,'-sDEVICE=jpeg','-dJPEGQ=95','-dColorDevice=true','-dColorConversionStrategy=/RGB','-dProcessColorModel=/DeviceRGB',`-sOutputFile=${outPath}`,inPath], { timeout: 20000 });
    if (!fs.existsSync(outPath)) throw new Error('No output');
    const outBuf = fs.readFileSync(outPath);
    return res.status(200).json({ jpeg: outBuf.toString('base64') });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Raster failed' });
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
};
