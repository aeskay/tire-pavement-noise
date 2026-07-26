const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile, spawn } = require('child_process');
const { OpenAI } = require('openai');
const ffmpegPath = require('ffmpeg-static');

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

let mainWindow;
let lastOpenDirectory = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Open .tpnproj project file
ipcMain.handle('dialog:openProject', async () => {
  const options = {
    properties: ['openFile'],
    filters: [{ name: 'TPIN Project', extensions: ['tpnproj'] }],
  };
  if (lastOpenDirectory) options.defaultPath = lastOpenDirectory;

  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, options);
  if (canceled || filePaths.length === 0) return null;
  lastOpenDirectory = path.dirname(filePaths[0]);
  return { filePath: filePaths[0], data: fs.readFileSync(filePaths[0], 'utf-8') };
});

// Save .tpnproj project file
ipcMain.handle('dialog:saveProject', async (event, data, filePath) => {
  let targetPath = filePath;
  if (!targetPath) {
    const options = {
      filters: [{ name: 'TPIN Project', extensions: ['tpnproj'] }],
    };
    if (lastOpenDirectory) options.defaultPath = lastOpenDirectory;

    const { canceled, filePath: newFilePath } = await dialog.showSaveDialog(mainWindow, options);
    if (canceled || !newFilePath) return null;
    targetPath = newFilePath;
  }
  lastOpenDirectory = path.dirname(targetPath);
  fs.writeFileSync(targetPath, data);
  return targetPath;
});

// Open a single raw text file (RTA or SPL Log)
ipcMain.handle('dialog:openRawFile', async () => {
  const options = {
    properties: ['openFile'],
    filters: [{ name: 'Text Files', extensions: ['txt'] }],
  };
  if (lastOpenDirectory) options.defaultPath = lastOpenDirectory;

  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, options);
  if (canceled || filePaths.length === 0) return null;
  lastOpenDirectory = path.dirname(filePaths[0]);
  return { filePath: filePaths[0], data: fs.readFileSync(filePaths[0], 'utf-8') };
});

// Open multiple raw text files at once (shift/ctrl select)
ipcMain.handle('dialog:openRawFiles', async () => {
  const options = {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Text Files', extensions: ['txt'] }],
  };
  if (lastOpenDirectory) options.defaultPath = lastOpenDirectory;

  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, options);
  if (canceled || filePaths.length === 0) return [];
  lastOpenDirectory = path.dirname(filePaths[0]);
  return filePaths.map((fp) => ({ filePath: fp, data: fs.readFileSync(fp, 'utf-8') }));
});

// Open an audio file via native dialog — returns the OS file path
ipcMain.handle('dialog:openAudioFile', async () => {
  const options = {
    properties: ['openFile'],
    filters: [{ name: 'Audio Files', extensions: ['mp3', 'wav', 'm4a', 'ogg', 'flac', 'aac', 'mpeg', 'mp4', 'webm'] }],
  };
  if (lastOpenDirectory) options.defaultPath = lastOpenDirectory;

  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, options);
  if (canceled || filePaths.length === 0) return null;
  lastOpenDirectory = path.dirname(filePaths[0]);
  return filePaths[0];
});

// Transcribe audio using Groq or OpenAI Whisper
ipcMain.handle('transcribeAudio', async (event, { filePath, apiKey, language, provider }) => {
  const sendProgress = (phase, percent, label) => {
    mainWindow.webContents.send('transcribe:progress', { phase, percent, label });
  };

  const openai = new OpenAI({
    apiKey,
    baseURL: provider === 'groq' ? 'https://api.groq.com/openai/v1' : undefined
  });

  const fileSizeMB = fs.statSync(filePath).size / (1024 * 1024);
  let fileToSend = filePath;
  let tempFilePath = null;

  // Compress only if file exceeds 24 MB
  if (fileSizeMB > 24) {
    const tempDir = app.getPath('downloads');
    tempFilePath = path.join(tempDir, `tpin_temp_${Date.now()}.mp3`);

    sendProgress('compress', 0, 'Compressing audio...');

    // Get duration first using ffprobe so we can compute real percentage
    let totalDurationSec = null;
    try {
      const probePath = ffmpegPath.replace('ffmpeg.exe', 'ffprobe.exe').replace('ffmpeg', 'ffprobe');
      if (fs.existsSync(probePath)) {
        const probe = await new Promise((resolve) => {
          execFile(probePath, [
            '-v', 'quiet', '-print_format', 'json', '-show_format', filePath
          ], (err, stdout) => {
            if (!err) {
              try { resolve(JSON.parse(stdout)); } catch { resolve(null); }
            } else resolve(null);
          });
        });
        if (probe && probe.format && probe.format.duration) {
          totalDurationSec = parseFloat(probe.format.duration);
        }
      }
    } catch (_) {}

    await new Promise((resolve, reject) => {
      const proc = spawn(ffmpegPath, [
        '-y',
        '-i', filePath,
        '-b:a', '32k',
        '-progress', 'pipe:1',
        '-nostats',
        tempFilePath
      ]);

      proc.stdout.on('data', (data) => {
        const text = data.toString();
        const match = text.match(/out_time_ms=(\d+)/);
        if (match && totalDurationSec) {
          const elapsedSec = parseInt(match[1], 10) / 1_000_000;
          const pct = Math.min(99, Math.round((elapsedSec / totalDurationSec) * 100));
          sendProgress('compress', pct, `Compressing audio... ${pct}%`);
        }
      });

      proc.on('error', reject);
      proc.on('close', (code) => {
        if (code === 0) {
          sendProgress('compress', 100, 'Compression complete.');
          resolve();
        } else {
          reject(new Error(`FFmpeg exited with code ${code}`));
        }
      });
    });

    if (!fs.existsSync(tempFilePath)) {
      throw new Error('Compressed audio file was not created.');
    }
    fileToSend = tempFilePath;
  }

  // API phase — simulate progress since the Whisper API is a single blocking request
  sendProgress('api', 0, 'Uploading to API...');
  let apiPct = 0;
  const apiTimer = setInterval(() => {
    apiPct = Math.min(90, apiPct + Math.random() * 6);
    sendProgress('api', Math.round(apiPct), `Transcribing... ${Math.round(apiPct)}%`);
  }, 1500);

  try {
    const transcription = await openai.audio.transcriptions.create({
      file: fs.createReadStream(fileToSend),
      model: provider === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1',
      language: language || undefined,
    });
    clearInterval(apiTimer);
    sendProgress('api', 100, 'Done!');
    return { text: transcription.text };
  } catch (err) {
    clearInterval(apiTimer);
    throw err;
  } finally {
    if (tempFilePath && fs.existsSync(tempFilePath)) {
      fs.unlinkSync(tempFilePath);
    }
  }
});
