const fs = require('fs');
exports.bytes = async (uri) => { const b = fs.readFileSync(uri.replace('file://', '')); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
