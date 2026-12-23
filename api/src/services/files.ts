import mongoose from 'mongoose';
import { pipeline } from 'node:stream/promises';
import type { Response } from 'express';
import { HttpError } from '../http.js';

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db!, { bucketName: 'files' });

/** The type is read from the file content, never trusted from the client. SVG is refused (it can carry scripts). */
export function sniff(b: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf' | 'application/postscript' | null {
  if (b.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (b.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.subarray(0, 5).toString() === '%PDF-') return 'application/pdf'; // includes modern .ai files
  if (b.subarray(0, 4).toString() === '%!PS') return 'application/postscript';
  return null;
}

export function saveFile(buffer: Buffer, name: string, contentType: string, kind: 'product' | 'logo' | 'bat') {
  const stream = bucket().openUploadStream(name, { metadata: { contentType, kind } });
  return new Promise<mongoose.mongo.ObjectId>((resolve, reject) => {
    stream.on('error', reject).on('finish', () => resolve(stream.id)).end(buffer);
  });
}

export const deleteFile = (id: unknown) => bucket().delete(new mongoose.mongo.ObjectId(String(id))).catch(() => {});

/** `kind` keeps the public image route from ever serving a customer's logo. */
export async function sendFile(res: Response, id: string, kind: 'product' | 'logo' | 'bat') {
  const [file] = await bucket().find({ _id: new mongoose.Types.ObjectId(id), 'metadata.kind': kind }).toArray();
  if (!file) throw new HttpError(404, 'Fichier introuvable');
  res.type(file.metadata!.contentType);
  if (kind !== 'product') res.attachment(file.filename);
  else res.set('Cache-Control', 'public, max-age=86400').set('Cross-Origin-Resource-Policy', 'cross-origin');
  await pipeline(bucket().openDownloadStream(file._id), res);
}
