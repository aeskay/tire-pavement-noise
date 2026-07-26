export interface RTAMetadata {
  date?: string;
  format?: string;
  isOneThirdOctave: boolean;
  targetLevel?: number;
  inputRms?: number;
  dBC?: number;
  dBA?: number;
  thd?: number;
  snr?: number;
  enob?: number;
  generated?: boolean;
}

export interface RTAData {
  metadata: RTAMetadata;
  data: { f: number; spl: number }[];
}

export function parseRTA(fileContent: string): RTAData {
  const lines = fileContent.split('\n');
  const metadata: RTAMetadata = { isOneThirdOctave: false };
  const data: { f: number; spl: number }[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('*')) {
      const headerContent = trimmed.substring(1).trim();
      
      if (headerContent.includes('Date:')) metadata.date = headerContent.replace('Date:', '').trim();
      if (headerContent.includes('Format:')) {
        metadata.format = headerContent.replace('Format:', '').trim();
        if (metadata.format.includes('1/3 octave RTA')) {
          metadata.isOneThirdOctave = true;
        }
      }
      if (headerContent.includes('dB A:')) metadata.dBA = parseFloat(headerContent.replace('dB A:', '').trim());
      // we can parse other fields similarly as needed
    } else {
      // Try to parse data row
      const parts = trimmed.split(',').map((s) => s.trim());
      if (parts.length >= 2) {
        const f = parseFloat(parts[0]);
        const spl = parseFloat(parts[1]);
        if (!isNaN(f) && !isNaN(spl)) {
          data.push({ f, spl });
        }
      }
    }
  }

  return { metadata, data };
}

export interface SPLLogMetadata {
  splCalOffset?: number;
  soundcardCal?: number;
  micCal?: number;
  date?: string;
  logLength?: string;
  logInterval?: string;
}

export interface SPLLogData {
  metadata: SPLLogMetadata;
  data: {
    time: number;
    lzs: number;
    lzsMin: number;
    lzsMax: number;
    lzpeak: number;
    lzeq: number;
  }[];
}

export function parseSPLLog(fileContent: string): SPLLogData {
  const lines = fileContent.split('\n');
  const metadata: SPLLogMetadata = {};
  const data: SPLLogData['data'] = [];

  let inDataSection = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.includes('SPL cal offset:')) {
      metadata.splCalOffset = parseFloat(trimmed.replace('SPL cal offset:', '').replace('dB', '').trim());
    } else if (trimmed.includes('Date:')) {
      metadata.date = trimmed.replace('Date:', '').trim();
    }

    if (trimmed.startsWith('Time[s]')) {
      inDataSection = true;
      continue;
    }

    if (inDataSection) {
      const parts = trimmed.split(/[\s,]+/).filter((s) => s.length > 0);
      if (parts.length >= 6) {
        const time = parseFloat(parts[0]);
        const lzs = parseFloat(parts[1]);
        const lzsMin = parseFloat(parts[2]);
        const lzsMax = parseFloat(parts[3]);
        const lzpeak = parseFloat(parts[4]);
        const lzeq = parseFloat(parts[5]);

        if (!isNaN(time) && !isNaN(lzs)) {
          data.push({ time, lzs, lzsMin, lzsMax, lzpeak, lzeq });
        }
      }
    }
  }

  return { metadata, data };
}

export function exportRTA(file: { fileName: string, data: { f: number; spl: number }[] }): string {
  let content = `* Format: 1/3 octave RTA\n`;
  content += `* Notes: Exported from TPIN Analyzer\n`;
  content += `*\n`;
  
  for (const row of file.data) {
    // Format the frequency and SPL to match REW output typical format
    content += `${row.f.toFixed(2)}, ${row.spl.toFixed(2)}\n`;
  }
  
  return content;
}
