import { readFile } from 'node:fs/promises';
import { basename, dirname, extname, join, parse } from 'node:path';
import proj4 from 'proj4';
import { fromFile } from 'geotiff';
import { sampleBilinear } from './heightmap-core.mjs';

const WGS84 = 'EPSG:4326';

function raster(width, height, values, options = {}) {
  return {
    width,
    height,
    values,
    noData: options.noData ?? null,
    originX: options.originX ?? 0,
    originY: options.originY ?? 0,
    pixelWidth: options.pixelWidth ?? 1,
    pixelHeight: options.pixelHeight ?? -1,
    crs: options.crs ?? WGS84,
    sampleIsPoint: true,
  };
}

async function readProjection(path) {
  const prjPath = join(dirname(path), `${parse(path).name}.prj`);
  try {
    const wkt = (await readFile(prjPath, 'utf8')).trim();
    if (wkt) return wkt;
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  return WGS84;
}

function parseAsciiGrid(text, crs = WGS84) {
  const lines = text.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const header = new Map();
  let cursor = 0;
  const knownHeaders = new Set(['NCOLS', 'NROWS', 'XLLCORNER', 'YLLCORNER', 'XLLCENTER', 'YLLCENTER', 'CELLSIZE', 'NODATA_VALUE']);
  while (cursor < lines.length) {
    const parts = lines[cursor].split(/\s+/u);
    const key = parts[0]?.toUpperCase();
    if (!key || !knownHeaders.has(key)) break;
    if (parts.length < 2) throw new Error(`Invalid ASCII grid header row: ${lines[cursor]}`);
    header.set(key, Number(parts[1]));
    cursor += 1;
  }

  const width = header.get('NCOLS');
  const height = header.get('NROWS');
  const cellSize = header.get('CELLSIZE');
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2 || !(cellSize > 0)) {
    throw new Error('ASCII grid needs NCOLS, NROWS and a positive CELLSIZE.');
  }
  const xCorner = header.get('XLLCORNER');
  const xCenter = header.get('XLLCENTER');
  const yCorner = header.get('YLLCORNER');
  const yCenter = header.get('YLLCENTER');
  if (xCorner === undefined && xCenter === undefined || yCorner === undefined && yCenter === undefined) {
    throw new Error('ASCII grid needs XLLCORNER/YLLCORNER or XLLCENTER/YLLCENTER.');
  }
  const values = new Float32Array(width * height);
  let sampleIndex = 0;
  for (; cursor < lines.length; cursor += 1) {
    for (const token of lines[cursor].split(/\s+/u)) {
      if (sampleIndex >= values.length) throw new Error('ASCII grid has more samples than its declared dimensions.');
      const value = Number(token);
      values[sampleIndex] = value;
      sampleIndex += 1;
    }
  }
  if (sampleIndex !== values.length) throw new Error(`ASCII grid expected ${values.length} samples but received ${sampleIndex}.`);

  const originX = xCorner === undefined ? xCenter : xCorner + cellSize / 2;
  const lowerYCenter = yCorner === undefined ? yCenter : yCorner + cellSize / 2;
  const originY = lowerYCenter + (height - 1) * cellSize;
  return raster(width, height, values, {
    noData: header.get('NODATA_VALUE'),
    originX,
    originY,
    pixelWidth: cellSize,
    pixelHeight: -cellSize,
    crs,
  });
}

async function readAsciiGrid(path) {
  return parseAsciiGrid(await readFile(path, 'utf8'), await readProjection(path));
}

async function readHgt(path) {
  const bytes = await readFile(path);
  if (bytes.length % 2 !== 0) throw new Error(`HGT file has an odd byte count: ${basename(path)}`);
  const size = Math.sqrt(bytes.length / 2);
  if (!Number.isInteger(size) || size < 2) throw new Error(`HGT file is not a square 16-bit grid: ${basename(path)}`);
  const match = basename(path).match(/^([NS])(\d{2})([EW])(\d{3})\.hgt$/iu);
  if (!match) throw new Error(`HGT filename must use the SRTM tile form N39E043.hgt: ${basename(path)}`);
  const latitude = Number(match[2]) * (match[1]?.toUpperCase() === 'S' ? -1 : 1);
  const longitude = Number(match[4]) * (match[3]?.toUpperCase() === 'W' ? -1 : 1);
  const values = new Float32Array(size * size);
  for (let index = 0; index < values.length; index += 1) values[index] = bytes.readInt16BE(index * 2);
  return raster(size, size, values, {
    noData: -32768,
    originX: longitude,
    originY: latitude + 1,
    pixelWidth: 1 / (size - 1),
    pixelHeight: -1 / (size - 1),
    crs: WGS84,
  });
}

function parseHdr(text) {
  const entries = new Map();
  for (const line of text.split(/\r?\n/u)) {
    const match = line.trim().match(/^([^\s]+)\s+(.+)$/u);
    if (match) entries.set(match[1].toUpperCase(), match[2].trim());
  }
  return entries;
}

function readNumber(bytes, offset, bits, pixelType, littleEndian) {
  if (bits === 8) return pixelType === 'SIGNEDINT' ? bytes.readInt8(offset) : bytes.readUInt8(offset);
  if (bits === 16) return pixelType === 'SIGNEDINT'
    ? bytes.readInt16LE(offset) * Number(littleEndian) + bytes.readInt16BE(offset) * Number(!littleEndian)
    : bytes.readUInt16LE(offset) * Number(littleEndian) + bytes.readUInt16BE(offset) * Number(!littleEndian);
  if (bits === 32 && pixelType === 'FLOAT') return littleEndian ? bytes.readFloatLE(offset) : bytes.readFloatBE(offset);
  if (bits === 32) return pixelType === 'SIGNEDINT'
    ? (littleEndian ? bytes.readInt32LE(offset) : bytes.readInt32BE(offset))
    : (littleEndian ? bytes.readUInt32LE(offset) : bytes.readUInt32BE(offset));
  throw new Error(`Unsupported BIL/HDR pixel encoding: ${pixelType} ${bits}-bit.`);
}

async function readBil(path) {
  const stem = parse(path).name;
  const header = parseHdr(await readFile(join(dirname(path), `${stem}.hdr`), 'utf8'));
  const width = Number(header.get('NCOLS'));
  const height = Number(header.get('NROWS'));
  const bands = Number(header.get('NBANDS') ?? '1');
  const bits = Number(header.get('NBITS'));
  const pixelType = (header.get('PIXELTYPE') ?? 'UNSIGNEDINT').toUpperCase();
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2) throw new Error('BIL/HDR needs valid NCOLS and NROWS.');
  if (bands !== 1) throw new Error('BIL/HDR currently supports one elevation band.');
  if (![8, 16, 32].includes(bits)) throw new Error(`BIL/HDR NBITS ${bits} is unsupported.`);
  if (!['SIGNEDINT', 'UNSIGNEDINT', 'FLOAT'].includes(pixelType)) throw new Error(`Unsupported BIL/HDR PIXELTYPE ${pixelType}.`);
  if (pixelType === 'FLOAT' && bits !== 32) throw new Error('BIL/HDR floating-point input must use NBITS 32.');
  const bytesPerSample = bits / 8;
  const rowBytes = Number(header.get('TOTALROWBYTES') ?? String(width * bytesPerSample));
  const skipBytes = Number(header.get('SKIPBYTES') ?? '0');
  if (rowBytes < width * bytesPerSample || !Number.isInteger(skipBytes) || skipBytes < 0) throw new Error('BIL/HDR row layout is invalid.');
  const bytes = await readFile(path);
  if (bytes.length < skipBytes + rowBytes * height) throw new Error('BIL file is shorter than its HDR dimensions declare.');
  const littleEndian = ['I', 'LSBFIRST', 'LITTLE_ENDIAN'].includes((header.get('BYTEORDER') ?? 'I').toUpperCase());
  const values = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      values[y * width + x] = readNumber(bytes, skipBytes + y * rowBytes + x * bytesPerSample, bits, pixelType, littleEndian);
    }
  }

  const originX = Number(header.get('ULXMAP'));
  const originY = Number(header.get('ULYMAP'));
  const cellX = Number(header.get('XDIM'));
  const cellY = Number(header.get('YDIM'));
  if (![originX, originY, cellX, cellY].every(Number.isFinite) || cellX === 0 || cellY === 0) {
    throw new Error('BIL/HDR needs ULXMAP, ULYMAP, XDIM and YDIM georeferencing values.');
  }
  return raster(width, height, values, {
    noData: Number(header.get('NODATA')),
    originX,
    originY,
    pixelWidth: cellX,
    pixelHeight: -Math.abs(cellY),
    crs: await readProjection(path),
  });
}

async function readGeoTiff(path) {
  const tiff = await fromFile(path);
  try {
    const image = await tiff.getImage();
    const width = image.getWidth();
    const height = image.getHeight();
    const data = await image.readRasters({ samples: [0], interleave: true });
    const values = Float32Array.from(data);
    const [rawOriginX, rawOriginY] = image.getOrigin();
    const [pixelWidth, pixelHeight] = image.getResolution();
    const originX = rawOriginX + (image.pixelIsArea() ? pixelWidth / 2 : 0);
    const originY = rawOriginY + (image.pixelIsArea() ? pixelHeight / 2 : 0);
    const keys = image.getGeoKeys() ?? {};
    const epsg = Number(keys.ProjectedCSTypeGeoKey ?? keys.GeographicTypeGeoKey ?? 4326);
    const crs = epsg > 0 && epsg !== 32767 ? `EPSG:${epsg}` : await readProjection(path);
    return raster(width, height, values, {
      noData: image.getGDALNoData(),
      originX,
      originY,
      pixelWidth,
      pixelHeight,
      crs,
    });
  } finally {
    await tiff.close();
  }
}

export async function readDemSource(path) {
  const extension = extname(path).toLowerCase();
  if (extension === '.hgt') return readHgt(path);
  if (extension === '.asc') return readAsciiGrid(path);
  if (extension === '.bil') return readBil(path);
  if (extension === '.tif' || extension === '.tiff') return readGeoTiff(path);
  throw new Error(`Unsupported DEM format: ${extension || '(no extension)'}`);
}

export function sampleRasterAtGeo(source, longitude, latitude) {
  let [x, y] = [longitude, latitude];
  if (source.crs !== WGS84) {
    try {
      [x, y] = proj4(WGS84, source.crs, [longitude, latitude]);
    } catch (error) {
      throw new Error(`Could not transform WGS84 coordinates into raster CRS ${source.crs}: ${error.message}`);
    }
  }
  const pixelX = (x - source.originX) / source.pixelWidth;
  const pixelY = (y - source.originY) / source.pixelHeight;
  if (pixelX < 0 || pixelY < 0 || pixelX > source.width - 1 || pixelY > source.height - 1) return Number.NaN;

  const x0 = Math.floor(pixelX);
  const y0 = Math.floor(pixelY);
  const x1 = Math.min(source.width - 1, x0 + 1);
  const y1 = Math.min(source.height - 1, y0 + 1);
  const fx = pixelX - x0;
  const fy = pixelY - y0;
  const neighbors = [
    [x0, y0, (1 - fx) * (1 - fy)],
    [x1, y0, fx * (1 - fy)],
    [x0, y1, (1 - fx) * fy],
    [x1, y1, fx * fy],
  ];
  let weightedTotal = 0;
  let weightTotal = 0;
  for (const [sampleX, sampleY, weight] of neighbors) {
    const value = source.values[sampleY * source.width + sampleX];
    if (weight <= 0 || !Number.isFinite(value) || source.noData !== null && value === source.noData) continue;
    weightedTotal += value * weight;
    weightTotal += weight;
  }
  return weightTotal > 0 ? weightedTotal / weightTotal : Number.NaN;
}
