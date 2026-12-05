import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

const MIME_MAP = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

export async function GET(_request, { params }) {
  const safeName = path.basename(params.filename || '');
  const filePath = path.resolve(process.cwd(), 'uploads/prescriptions', safeName);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }
  const ext = path.extname(safeName).toLowerCase();
  const data = fs.readFileSync(filePath);
  return new NextResponse(data, {
    headers: {
      'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${safeName}"`
    }
  });
}
