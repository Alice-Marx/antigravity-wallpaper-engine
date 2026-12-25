import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { findFfmpeg } from './converter.js';

export interface PkgEntry {
  name: string;
  offset: number;
  size: number;
}

export interface ExtractedPkgResult {
  imagePath: string;
  sourceEntry: string;
  width?: number;
  height?: number;
  method: 'raw-image' | 'tex-embedded' | 'tex-dds' | 'tex-rgba';
}

/**
 * Pure-TypeScript LZ4 block decompressor for Wallpaper Engine TEXB containers.
 */
function decompressLz4Block(src: Buffer, expectedSize: number): Buffer {
  const out = Buffer.alloc(expectedSize);
  let ip = 0;
  let op = 0;
  const srcLen = src.length;

  while (ip < srcLen) {
    const token = src[ip++];
    let literalLen = token >>> 4;
    if (literalLen === 15) {
      let b: number;
      do {
        if (ip >= srcLen) throw new Error('Truncated LZ4 literal length');
        b = src[ip++];
        literalLen += b;
      } while (b === 255);
    }

    if (literalLen > 0) {
      if (ip + literalLen > srcLen || op + literalLen > expectedSize) {
        throw new Error('LZ4 literal out of bounds');
      }
      src.copy(out, op, ip, ip + literalLen);
      ip += literalLen;
      op += literalLen;
    }

    if (ip >= srcLen) break;

    if (ip + 2 > srcLen) throw new Error('Truncated LZ4 offset');
    const offset = src.readUInt16LE(ip);
    ip += 2;
    if (offset === 0 || offset > op) throw new Error('Invalid LZ4 match offset');

    let matchLen = (token & 0x0f) + 4;
    if ((token & 0x0f) === 15) {
      let b: number;
      do {
        if (ip >= srcLen) throw new Error('Truncated LZ4 match length');
        b = src[ip++];
        matchLen += b;
      } while (b === 255);
    }

    if (op + matchLen > expectedSize) {
      throw new Error('LZ4 match out of bounds');
    }

    // Copy byte-by-byte to safely handle overlapping matches
    let matchPos = op - offset;
    for (let i = 0; i < matchLen; i++) {
      out[op++] = out[matchPos++];
    }
  }

  return out;
}

function readLengthPrefixedString(buf: Buffer, pos: number): { value: string; next: number } {
  if (pos + 4 > buf.length) throw new Error('Unexpected EOF reading string length');
  const len = buf.readInt32LE(pos);
  pos += 4;
  if (len < 0 || len > 4096 || pos + len > buf.length) {
    throw new Error(`Invalid string length: ${len}`);
  }
  const value = buf.toString('utf8', pos, pos + len);
  return { value, next: pos + len };
}

function readNullTerminatedAscii(buf: Buffer, pos: number, maxLen = 16): { value: string; next: number } {
  let end = pos;
  while (end < buf.length && end - pos < maxLen && buf[end] !== 0) {
    end++;
  }
  const value = buf.toString('ascii', pos, end);
  return { value, next: end < buf.length && buf[end] === 0 ? end + 1 : end };
}

export function parsePkgIndex(pkgPath: string): { entries: PkgEntry[]; dataStart: number } | null {
  let fd: number;
  try {
    fd = fs.openSync(pkgPath, 'r');
  } catch {
    return null;
  }

  try {
    const stat = fs.fstatSync(fd);
    if (stat.size < 24) return null;

    // Header is almost always < 1 MiB
    const headerBuf = Buffer.alloc(Math.min(stat.size, 2 * 1024 * 1024));
    fs.readSync(fd, headerBuf, 0, headerBuf.length, 0);

    const magic = readLengthPrefixedString(headerBuf, 0);
    if (!magic.value.startsWith('PKGV')) return null;

    let pos = magic.next;
    const entryCount = headerBuf.readInt32LE(pos);
    pos += 4;
    if (entryCount <= 0 || entryCount > 50000) return null;

    const entries: PkgEntry[] = [];
    for (let i = 0; i < entryCount; i++) {
      const nameRes = readLengthPrefixedString(headerBuf, pos);
      pos = nameRes.next;
      if (pos + 8 > headerBuf.length) return null;
      const offset = headerBuf.readUInt32LE(pos);
      const size = headerBuf.readUInt32LE(pos + 4);
      pos += 8;
      entries.push({ name: nameRes.value, offset, size });
    }

    return { entries, dataStart: pos };
  } catch {
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

function readPkgEntryBuffer(pkgPath: string, dataStart: number, entry: PkgEntry): Buffer {
  const fd = fs.openSync(pkgPath, 'r');
  try {
    const out = Buffer.alloc(entry.size);
    fs.readSync(fd, out, 0, entry.size, dataStart + entry.offset);
    return out;
  } finally {
    fs.closeSync(fd);
  }
}

function detectImageMagic(buf: Buffer): '.png' | '.jpg' | '.webp' | '.gif' | '.bmp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  if (buf.toString('ascii', 0, 4) === 'GIF8') return '.gif';
  if (buf[0] === 0x42 && buf[1] === 0x4d) return '.bmp';
  return null;
}

function buildDdsHeader(width: number, height: number, fourCC: 'DXT1' | 'DXT3' | 'DXT5', dataSize: number): Buffer {
  const header = Buffer.alloc(128);
  header.write('DDS ', 0, 4, 'ascii');
  header.writeUInt32LE(124, 4); // dwSize
  // DDSD_CAPS | DDSD_HEIGHT | DDSD_WIDTH | DDSD_PIXELFORMAT | DDSD_LINEARSIZE
  header.writeUInt32LE(0x1 | 0x2 | 0x4 | 0x1000 | 0x80000, 8);
  header.writeUInt32LE(height, 12);
  header.writeUInt32LE(width, 16);
  header.writeUInt32LE(dataSize, 20);
  header.writeUInt32LE(0, 24); // depth
  header.writeUInt32LE(1, 28); // mipMapCount

  // PixelFormat at offset 76
  header.writeUInt32LE(32, 76); // pfSize
  header.writeUInt32LE(0x4, 80); // DDPF_FOURCC
  header.write(fourCC, 84, 4, 'ascii');

  // dwCaps at offset 108
  header.writeUInt32LE(0x1000, 108); // DDSCAPS_TEXTURE
  return header;
}

function decodeTexBufferToImage(
  texBuf: Buffer,
  outDir: string,
  baseName: string,
): { imagePath: string; width: number; height: number; method: ExtractedPkgResult['method'] } | null {
  try {
    let pos = 0;
    const m1 = readNullTerminatedAscii(texBuf, pos);
    if (!m1.value.startsWith('TEXV')) return null;
    pos = m1.next;

    const m2 = readNullTerminatedAscii(texBuf, pos);
    if (!m2.value.startsWith('TEXI')) return null;
    pos = m2.next;

    const texFormat = texBuf.readInt32LE(pos);
    pos += 4;
    pos += 4; // flags
    const texWidth = texBuf.readInt32LE(pos);
    pos += 4;
    const texHeight = texBuf.readInt32LE(pos);
    pos += 4;
    const imgWidth = texBuf.readInt32LE(pos);
    pos += 4;
    const imgHeight = texBuf.readInt32LE(pos);
    pos += 4;
    pos += 4; // unk

    const m3 = readNullTerminatedAscii(texBuf, pos);
    if (!m3.value.startsWith('TEXB')) return null;
    pos = m3.next;
    const texbVer = parseInt(m3.value.slice(4), 10) || 1;

    const imageCount = texBuf.readInt32LE(pos);
    pos += 4;
    if (imageCount <= 0 || imageCount > 100) return null;

    if (texbVer >= 3) {
      pos += 4; // freeimage format
    }
    if (texbVer >= 4) {
      pos += 4; // isVideoMp4 flag in TEXB0004
    }

    const mipmapCount = texBuf.readInt32LE(pos);
    pos += 4;
    if (mipmapCount <= 0 || mipmapCount > 32) return null;

    const mipWidth = texBuf.readInt32LE(pos);
    pos += 4;
    const mipHeight = texBuf.readInt32LE(pos);
    pos += 4;

    let isLz4 = false;
    let decompressedSize = 0;
    if (texbVer >= 2) {
      isLz4 = texBuf.readInt32LE(pos) === 1;
      pos += 4;
      decompressedSize = texBuf.readInt32LE(pos);
      pos += 4;
    }

    const byteCount = texBuf.readInt32LE(pos);
    pos += 4;
    if (byteCount <= 0 || pos + byteCount > texBuf.length) return null;

    let payload = texBuf.subarray(pos, pos + byteCount);
    if (isLz4 && decompressedSize > 0 && decompressedSize < 120 * 1024 * 1024) {
      payload = decompressLz4Block(payload, decompressedSize);
    }

    const finalW = imgWidth > 0 ? imgWidth : mipWidth || texWidth;
    const finalH = imgHeight > 0 ? imgHeight : mipHeight || texHeight;

    // 1. Check if payload is already a standard image container (PNG/JPG/WebP/GIF/BMP)
    const detected = detectImageMagic(payload);
    if (detected) {
      const outPath = path.join(outDir, `${baseName}${detected}`);
      fs.writeFileSync(outPath, payload);
      return { imagePath: outPath, width: finalW, height: finalH, method: 'tex-embedded' };
    }

    // Check MP4 inside TEXB0004
    if (payload.length > 12 && payload.toString('ascii', 4, 8) === 'ftyp') {
      const outPath = path.join(outDir, `${baseName}.mp4`);
      fs.writeFileSync(outPath, payload);
      return { imagePath: outPath, width: finalW, height: finalH, method: 'tex-embedded' };
    }

    const ffmpeg = findFfmpeg();
    if (!ffmpeg) return null;

    // 2. DXT1 (format 7), DXT3 (format 6), DXT5 (format 4) -> wrap as DDS and decode with FFmpeg
    const dxtMap: Record<number, 'DXT1' | 'DXT3' | 'DXT5'> = {
      4: 'DXT5',
      6: 'DXT3',
      7: 'DXT1',
    };
    const fourCC = dxtMap[texFormat];
    if (fourCC && mipWidth > 0 && mipHeight > 0) {
      const ddsPath = path.join(outDir, `${baseName}.dds`);
      const webpPath = path.join(outDir, `${baseName}.webp`);
      const header = buildDdsHeader(mipWidth, mipHeight, fourCC, payload.length);
      fs.writeFileSync(ddsPath, Buffer.concat([header, payload]));
      try {
        const cropW = imgWidth > 0 && imgWidth <= mipWidth ? imgWidth : mipWidth;
        const cropH = imgHeight > 0 && imgHeight <= mipHeight ? imgHeight : mipHeight;
        execFileSync(
          ffmpeg,
          [
            '-y',
            '-i', ddsPath,
            '-vf', `crop=${cropW}:${cropH}:0:0`,
            '-c:v', 'libwebp',
            '-q:v', '90',
            webpPath,
          ],
          { stdio: 'ignore', timeout: 20000 },
        );
        if (fs.existsSync(ddsPath)) fs.unlinkSync(ddsPath);
        if (fs.existsSync(webpPath)) {
          return { imagePath: webpPath, width: cropW, height: cropH, method: 'tex-dds' };
        }
      } catch {
        if (fs.existsSync(ddsPath)) fs.unlinkSync(ddsPath);
      }
    }

    // 3. Raw RGBA8888 (format 0) -> pipe to FFmpeg
    if (texFormat === 0 && mipWidth > 0 && mipHeight > 0 && payload.length >= mipWidth * mipHeight * 4) {
      const rawPath = path.join(outDir, `${baseName}.rgba`);
      const webpPath = path.join(outDir, `${baseName}.webp`);
      fs.writeFileSync(rawPath, payload.subarray(0, mipWidth * mipHeight * 4));
      try {
        const cropW = imgWidth > 0 && imgWidth <= mipWidth ? imgWidth : mipWidth;
        const cropH = imgHeight > 0 && imgHeight <= mipHeight ? imgHeight : mipHeight;
        execFileSync(
          ffmpeg,
          [
            '-y',
            '-f', 'rawvideo',
            '-pix_fmt', 'rgba',
            '-s', `${mipWidth}x${mipHeight}`,
            '-i', rawPath,
            '-vf', `crop=${cropW}:${cropH}:0:0`,
            '-c:v', 'libwebp',
            '-q:v', '90',
            webpPath,
          ],
          { stdio: 'ignore', timeout: 20000 },
        );
        if (fs.existsSync(rawPath)) fs.unlinkSync(rawPath);
        if (fs.existsSync(webpPath)) {
          return { imagePath: webpPath, width: cropW, height: cropH, method: 'tex-rgba' };
        }
      } catch {
        if (fs.existsSync(rawPath)) fs.unlinkSync(rawPath);
      }
    }
  } catch {
    return null;
  }
  return null;
}

function scoreTexCandidate(entry: PkgEntry): number {
  const lower = entry.name.toLowerCase();
  let score = entry.size;
  if (lower.includes('mask') || lower.includes('particle') || lower.includes('smoke') || lower.includes('spark') || lower.includes('rain') || lower.includes('snow') || lower.includes('normal') || lower.includes('depth') || lower.includes('alpha') || lower.includes('light') || lower.includes('glow') || lower.includes('leaf') || lower.includes('petal') || lower.includes('cloud')) {
    score *= 0.08;
  }
  if (lower.includes('bg') || lower.includes('back') || lower.includes('main') || lower.includes('wall') || lower.includes('scene') || lower.includes('4k') || lower.includes('2k')) {
    score *= 2.5;
  }
  return score;
}

export function findScenePkgFile(projectDir: string): string | null {
  const direct = path.join(projectDir, 'scene.pkg');
  if (fs.existsSync(direct)) return direct;
  try {
    for (const f of fs.readdirSync(projectDir)) {
      if (f.toLowerCase().endsWith('.pkg')) {
        return path.join(projectDir, f);
      }
    }
  } catch {
    return null;
  }
  return null;
}

export interface ExtractedPkgAudio {
  audioPath: string;
  sourceEntry: string;
  sizeBytes: number;
}

/**
 * Extracts the primary BGM / ambient audio track embedded inside a Wallpaper Engine scene.pkg
 * (e.g. sounds/*.mp3, *.ogg, *.wav, *.flac, *.m4a).
 */
export function extractScenePkgAudio(
  projectDir: string,
  cacheRoot: string,
  cacheKey: string,
): ExtractedPkgAudio | null {
  const pkgPath = findScenePkgFile(projectDir);
  if (!pkgPath) return null;

  const itemCacheDir = path.join(cacheRoot, cacheKey.replace(/[^a-zA-Z0-9_-]/g, '_'));
  const metaPath = path.join(itemCacheDir, 'audio-meta.json');

  if (fs.existsSync(metaPath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as ExtractedPkgAudio | { none: true };
      if ('none' in cached) return null;
      if (cached.audioPath && fs.existsSync(cached.audioPath)) {
        return cached;
      }
    } catch {
      // re-extract
    }
  }

  const parsed = parsePkgIndex(pkgPath);
  if (!parsed) return null;

  fs.mkdirSync(itemCacheDir, { recursive: true });

  const audioEntries = parsed.entries
    .filter((e) => /\.(mp3|ogg|wav|m4a|flac|opus)$/i.test(e.name) && e.size > 20_000 && e.size < 150 * 1024 * 1024)
    .sort((a, b) => {
      const score = (e: PkgEntry) => {
        let s = e.size;
        const n = e.name.toLowerCase();
        if (/(bgm|music|loop|ambient|rain|song|main|theme)/i.test(n)) s *= 2.5;
        if (/(click|hover|ui|sfx|beep)/i.test(n)) s *= 0.1;
        return s;
      };
      return score(b) - score(a);
    });

  if (audioEntries.length === 0) {
    fs.writeFileSync(metaPath, JSON.stringify({ none: true }), 'utf8');
    return null;
  }

  const top = audioEntries[0];
  const ext = path.extname(top.name).toLowerCase();
  const outPath = path.join(itemCacheDir, `audio${ext}`);
  const buf = readPkgEntryBuffer(pkgPath, parsed.dataStart, top);
  fs.writeFileSync(outPath, buf);

  const result: ExtractedPkgAudio = {
    audioPath: outPath,
    sourceEntry: top.name,
    sizeBytes: buf.length,
  };
  fs.writeFileSync(metaPath, JSON.stringify(result, null, 2), 'utf8');
  return result;
}

/**
 * Extracts the highest-resolution background image from a Wallpaper Engine scene.pkg.
 * Caches result under cacheRoot/<cacheKey>/ so repeat calls are instant.
 */
export function extractScenePkgWallpaper(
  projectDir: string,
  cacheRoot: string,
  cacheKey: string,
): ExtractedPkgResult | null {
  const pkgPath = findScenePkgFile(projectDir);
  if (!pkgPath) return null;

  const itemCacheDir = path.join(cacheRoot, cacheKey.replace(/[^a-zA-Z0-9_-]/g, '_'));
  const metaPath = path.join(itemCacheDir, 'meta.json');

  if (fs.existsSync(metaPath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as ExtractedPkgResult;
      if (cached.imagePath && fs.existsSync(cached.imagePath)) {
        return cached;
      }
    } catch {
      // re-extract
    }
  }

  const parsed = parsePkgIndex(pkgPath);
  if (!parsed) return null;

  fs.mkdirSync(itemCacheDir, { recursive: true });

  // 1. Check for direct high-res raw images/videos inside the pkg first
  const rawMedia = parsed.entries
    .filter((e) => /\.(png|jpg|jpeg|webp|mp4|webm)$/i.test(e.name) && e.size > 40_000)
    .sort((a, b) => scoreTexCandidate(b) - scoreTexCandidate(a));

  if (rawMedia.length > 0) {
    const top = rawMedia[0];
    const buf = readPkgEntryBuffer(pkgPath, parsed.dataStart, top);
    const ext = path.extname(top.name).toLowerCase();
    const outPath = path.join(itemCacheDir, `extracted${ext}`);
    fs.writeFileSync(outPath, buf);
    const res: ExtractedPkgResult = {
      imagePath: outPath,
      sourceEntry: top.name,
      method: 'raw-image',
    };
    fs.writeFileSync(metaPath, JSON.stringify(res, null, 2), 'utf8');
    return res;
  }

  // 2. Check for large embedded MP4 video inside TEXB0003/0004 (streamed without loading 300+ MiB into RAM)
  const videoTex = parsed.entries
    .filter((e) => e.name.toLowerCase().endsWith('.tex') && e.size > 1_000_000 && e.size < 800 * 1024 * 1024)
    .sort((a, b) => b.size - a.size)
    .slice(0, 3);

  for (const entry of videoTex) {
    const fd = fs.openSync(pkgPath, 'r');
    try {
      const head = Buffer.alloc(Math.min(256, entry.size));
      fs.readSync(fd, head, 0, head.length, parsed.dataStart + entry.offset);
      const ftypIdx = head.indexOf(Buffer.from('ftyp'));
      if (ftypIdx >= 4 && ftypIdx < 200) {
        const mp4StartInEntry = ftypIdx - 4;
        const mp4Size = entry.size - mp4StartInEntry;
        const outPath = path.join(itemCacheDir, 'extracted.mp4');
        const outFd = fs.openSync(outPath, 'w');
        try {
          const chunk = Buffer.alloc(4 * 1024 * 1024);
          let remaining = mp4Size;
          let filePos = parsed.dataStart + entry.offset + mp4StartInEntry;
          while (remaining > 0) {
            const toRead = Math.min(chunk.length, remaining);
            const read = fs.readSync(fd, chunk, 0, toRead, filePos);
            if (read <= 0) break;
            fs.writeSync(outFd, chunk, 0, read);
            filePos += read;
            remaining -= read;
          }
        } finally {
          fs.closeSync(outFd);
        }
        const res: ExtractedPkgResult = {
          imagePath: outPath,
          sourceEntry: entry.name,
          method: 'tex-embedded',
        };
        fs.writeFileSync(metaPath, JSON.stringify(res, null, 2), 'utf8');
        return res;
      }
    } finally {
      fs.closeSync(fd);
    }
  }

  // 3. Otherwise inspect standard .tex candidates (prefer largest non-mask/non-particle background texture)
  const texCandidates = parsed.entries
    .filter((e) => e.name.toLowerCase().endsWith('.tex') && e.size > 20_000 && e.size < 80 * 1024 * 1024)
    .sort((a, b) => scoreTexCandidate(b) - scoreTexCandidate(a))
    .slice(0, 6);

  let bestResult: ExtractedPkgResult | null = null;
  let bestPixels = 0;

  for (let i = 0; i < texCandidates.length; i++) {
    const entry = texCandidates[i];
    const buf = readPkgEntryBuffer(pkgPath, parsed.dataStart, entry);
    const decoded = decodeTexBufferToImage(buf, itemCacheDir, `tex-${i}`);
    if (!decoded) continue;

    const pixels = (decoded.width || 0) * (decoded.height || 0);
    // Prefer widescreen / large resolution image as main wallpaper background
    const aspectBonus = decoded.width >= decoded.height ? 1.35 : 1;
    if (pixels * aspectBonus > bestPixels) {
      bestPixels = pixels * aspectBonus;
      bestResult = {
        imagePath: decoded.imagePath,
        sourceEntry: entry.name,
        width: decoded.width,
        height: decoded.height,
        method: decoded.method,
      };
      // Stop early once we found a crisp >= 1080p background
      if (decoded.width >= 1600 && decoded.height >= 900) {
        break;
      }
    }
  }

  if (bestResult) {
    // Remove non-winning temp extractions
    for (const f of fs.readdirSync(itemCacheDir)) {
      const full = path.join(itemCacheDir, f);
      if (full !== bestResult.imagePath && f !== 'meta.json') {
        try {
          fs.unlinkSync(full);
        } catch {
          // ignore
        }
      }
    }
    fs.writeFileSync(metaPath, JSON.stringify(bestResult, null, 2), 'utf8');
    return bestResult;
  }

  return null;
}
