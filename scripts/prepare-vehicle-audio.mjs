import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { constants } from 'node:fs';
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const sourceDir = fileURLToPath(new URL('../games/traffic-lane-defender/assets/sounds/', import.meta.url));
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const outputDir = values.out ? path.resolve(values.out) : sourceDir;

// Keep vendor recordings out of Git. These are the exact Mixkit preview
// recordings referenced in the existing game's credits.
const sources = {
  'red-sedan': [1559, '15af6f4eb8c314a57c7a68c1e0e14508d6b73f97a2fdfad17612026405cf3d17'],
  'purple-hatchback': [1538, 'a4e9bb428ccefdb09275a26c892cc9a472968f9863170fb7614a246939730ec0'],
  'yellow-taxi': [719, '6a963f6e2966be748ac5d653e278887946740715f52765cdaf7777472ef3d37e'],
  'blue-bus': [3033, '61babf16f9009c5aa9de2c888a43efc1145c5b4fbd85a088bbae28970ac0d50a'],
  'orange-van': [1623, '1ab5c9d5094c517bdccfa9f01d68857e9be73c055f705e3d7b01ab0f23f99ff9'],
  'tow-truck': [1077, '8a277d6e85b2808d5f772d360a829ce2851d6936671a62f79f396909efd0fa36'],
  'dump-truck': [1622, '8e9a2d396c7d49e6441881f1c755b1c99ff2063931600ecd42e83f39511c8fcc'],
  'cement-mixer': [813, 'a3cec11dbcebe512339f60b2ac30f69ddb35ca045951cc07c119631bd50d6ddb'],
  'road-roller': [802, '12ea401a3718492c49d369b94594c7abb34003c0783f5fb55431d1f335519f7c'],
  'mobile-crane': [1618, '4df1940e0980f4f18f3fa0bad1651d993cf5a82a6c68b5fb94b8fb31d7f412ee'],
};

const sampleRate = 44100;
const sampleCount = 2 * sampleRate;
const byteCount = 2 * sampleCount;

async function exists(file) {
  try {
    if (!(await stat(file)).isFile()) throw new Error(`Expected a file at ${file}`);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function decodeTrack(input, { vehicle, windowStart, windowDuration }) {
  const firstSample = Math.round(windowStart * sampleRate);
  const windowSamples = Math.round(windowDuration * sampleRate);
  const filters = [
    // Match the original conversion, which kept channel 1 of stereo previews.
    'pan=mono|c0=c0',
    `aresample=${sampleRate}`,
    `atrim=start_sample=${firstSample}:end_sample=${firstSample + windowSamples}`,
    'asetpts=PTS-STARTPTS',
  ];
  if (vehicle === 'yellow-taxi') {
    // The published taxi clip repeats this short horn at the same sample offset.
    filters.push('aloop=loop=1:size=40484', `atrim=end_sample=${windowSamples}`);
  }
  filters.push(
    'afade=t=in:ss=0:ns=970:curve=hsin',
    `afade=t=out:ss=${windowSamples - 3528}:ns=3528:curve=hsin`,
    `apad=whole_len=${sampleCount}`,
  );
  const ffmpeg = spawn(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-i', 'pipe:0', '-map', '0:a:0',
    '-af', filters.join(','), '-ac', '1', '-ar', String(sampleRate), '-f', 's16le', 'pipe:1',
  ], { stdio: ['pipe', 'pipe', 'pipe'] });
  const chunks = [];
  const errors = [];
  ffmpeg.stdout.on('data', (chunk) => chunks.push(chunk));
  ffmpeg.stderr.on('data', (chunk) => errors.push(chunk));
  // The exit status and stderr report an early decoder failure.
  ffmpeg.stdin.on('error', () => {});
  ffmpeg.stdin.end(input);
  const [exitCode] = await once(ffmpeg, 'close').catch((cause) => {
    if (cause.code === 'ENOENT') {
      throw new Error('FFmpeg is required to prepare missing vehicle sounds. Install it or set FFMPEG_PATH.', { cause });
    }
    throw cause;
  });
  if (exitCode !== 0) {
    throw new Error(`FFmpeg could not decode ${vehicle}: ${Buffer.concat(errors).toString().trim()}`);
  }
  const samples = Buffer.concat(chunks);
  if (samples.length !== byteCount) throw new Error(`Unexpected PCM length for ${vehicle}: ${samples.length}`);
  return samples;
}

function encodeWav(samples) {
  let peak = 0;
  for (let offset = 0; offset < samples.length; offset += 2) {
    peak = Math.max(peak, Math.abs(samples.readInt16LE(offset)));
  }
  if (peak === 0) throw new Error('Decoded vehicle sound is silent');
  const gain = Math.min(3, 23124 / peak);
  for (let offset = 0; offset < samples.length; offset += 2) {
    samples.writeInt16LE(Math.round(samples.readInt16LE(offset) * gain), offset);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF');
  header.writeUInt32LE(36 + samples.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
}

const credits = JSON.parse(await readFile(path.join(sourceDir, 'vehicle-sounds-credits.json'), 'utf8'));
const names = Object.keys(sources);
const creditsByVehicle = new Map(credits.tracks.map((track) => [track.vehicle, track]));
const jobs = [];
for (const vehicle of names) {
  const destination = path.join(outputDir, `${vehicle}.wav`);
  if (await exists(destination)) continue;

  const credit = creditsByVehicle.get(vehicle);
  const [id, sha256] = sources[vehicle];
  const url = `https://assets.mixkit.co/active_storage/sfx/${id}/${id}-preview.mp3`;
  if (credit?.mixkitId !== id || credit.previewUrl !== url || !Number.isFinite(credit.windowStart)
      || credit.windowStart < 0 || credit.windowDuration !== 1.95) {
    throw new Error(`Unexpected Mixkit credits entry for ${vehicle}`);
  }
  jobs.push({ credit, url, sha256, destination });
}

if (jobs.length > 0) await mkdir(outputDir, { recursive: true });
for (const { credit, url, sha256, destination } of jobs) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Mixkit download failed for ${credit.vehicle} (HTTP ${response.status})`);
  const mp3 = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(mp3).digest('hex') !== sha256) {
    throw new Error(`Mixkit download does not match its recorded SHA-256 for ${credit.vehicle}`);
  }
  const wav = encodeWav(await decodeTrack(mp3, credit));
  const pending = path.join(outputDir, `.${credit.vehicle}-${randomUUID()}.tmp`);
  try {
    await writeFile(pending, wav, { flag: 'wx' });
    await copyFile(pending, destination, constants.COPYFILE_EXCL);
    console.log(`Prepared ${path.basename(destination)} from credited Mixkit audio`);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  } finally {
    await rm(pending, { force: true });
  }
}

if (!jobs.length) console.log('All 10 vehicle sounds already exist; kept the existing files.');
