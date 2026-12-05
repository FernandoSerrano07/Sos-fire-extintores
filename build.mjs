// Construye dist/index.html: una sola página que funciona sin internet una vez abierta.
// - Inserta ExcelJS, jsPDF y jsPDF-AutoTable, la capa de Firebase y el código de la app.
// - Inserta el logo, la plantilla de la hoja 2 y los 302 extintores de Decameron Salinitas.
// - Lee FIREBASE_CONFIG y ADMIN_EMAILS de las variables de entorno (Render → Environment).
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

const read = (p) => readFileSync(p, 'utf8');
const lib = (p) => read(`node_modules/${p}`);

function leerConfigNube() {
  let raw = (process.env.FIREBASE_CONFIG || '').trim();
  if (!raw) { console.log('  Firebase: NO configurado (la app mostrará cómo conectarlo)'); return null; }
  if (/rules_version|match \/databases/.test(raw)) throw new Error('FIREBASE_CONFIG tiene las REGLAS de Firestore. Ahí va el bloque "const firebaseConfig = { apiKey: ... }" (Firebase → Configuración del proyecto → Tus apps → Config).');
  raw = raw.replace(/^[^{]*/, '').replace(/[^}]*$/, ''); // quita "const firebaseConfig =" y ";"
  let cfg;
  try { cfg = JSON.parse(raw); } catch { try { cfg = Function(`"use strict"; return (${raw});`)(); } catch { throw new Error('FIREBASE_CONFIG no es válido. Pegue el bloque "const firebaseConfig = { apiKey: ... }" tal cual lo da Firebase.'); } }
  for (const k of ['apiKey', 'authDomain', 'projectId', 'appId']) if (!cfg[k]) throw new Error(`FIREBASE_CONFIG no tiene "${k}"`);
  console.log(`  Firebase: proyecto "${cfg.projectId}"${cfg.emulator ? ' (EMULADOR)' : ''}`);
  return cfg;
}
const admins = (process.env.ADMIN_EMAILS || '').split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
console.log(`  Administradores por correo: ${admins.length ? admins.length : 'ninguno (defina ADMIN_EMAILS)'}`);

const nube = leerConfigNube();
const cloud = (await build({ entryPoints: ['src/cloud.js'], bundle: true, minify: true, format: 'iife', target: 'es2019', write: false, legalComments: 'none' })).outputFiles[0].text;
const app = read('src/app.js');
const decameron = JSON.parse(read('assets/decameron_salinitas.json'));
console.log(`  Decameron Salinitas: ${decameron.extintores.length} extintores`);

const noScriptEnd = (s) => s.replace(/<\/script/gi, '<\\/script');
let html = read('src/app.html');
const reemplazos = {
  '/*LIB_EXCELJS*/': lib('exceljs/dist/exceljs.min.js'),
  '/*LIB_JSZIP*/': lib('jszip/dist/jszip.min.js'),
  '/*LIB_JSPDF*/': lib('jspdf/dist/jspdf.umd.min.js'),
  '/*LIB_AUTOTABLE*/': lib('jspdf-autotable/dist/jspdf.plugin.autotable.min.js'),
  '/*LIB_CLOUD*/': noScriptEnd(cloud),
  '/*APP_JS*/': noScriptEnd(app),
  '/*LOGO_B64*/': readFileSync('assets/logo.png').toString('base64'),
  '/*MCC_CD_B64*/': readFileSync('assets/mccormick_cd_anexo.docx').toString('base64'),
  '/*MCC_PL_B64*/': readFileSync('assets/mccormick_planta.docx').toString('base64'),
  '/*TEMPLATE_B64*/': readFileSync('assets/plantilla_extintores.xlsx').toString('base64'),
  '/*DECAMERON_JSON*/': noScriptEnd(JSON.stringify(decameron)),
  '/*CLOUD_CONFIG*/null': nube ? JSON.stringify(nube) : 'null',
  '/*ADMIN_EMAILS*/[]': JSON.stringify(admins),
};
for (const [k, v] of Object.entries(reemplazos)) {
  if (html.split(k).length !== 2) throw new Error(`Marcador ${k} no encontrado una sola vez en src/app.html`);
  html = html.split(k).join(v);
}
// Ambiente de pruebas (Render → Environment: AMBIENTE=pruebas): letrero rojo fijo y título distinto,
// para que nadie lo confunda con la app de los técnicos. En producción no se define y no cambia nada.
const ambiente = (process.env.AMBIENTE || '').trim().toLowerCase();
if (ambiente === 'pruebas') {
  const proy = nube && nube.projectId ? ` · base de datos: ${nube.projectId}` : '';
  html = html.replace('<title>Extintores · SOS FIRE</title>', '<title>PRUEBAS · Extintores · SOS FIRE</title>')
    .replace('<body>', `<body><div style="position:sticky;top:0;z-index:99999;background:#C90012;color:#fff;font:700 13px/1.2 system-ui,sans-serif;text-align:center;padding:6px 8px">AMBIENTE DE PRUEBAS — no es la app de los técnicos${proy}</div>`);
  console.log(`  Ambiente: PRUEBAS${proy}`);
}
if (existsSync('dist')) rmSync('dist', { recursive: true });
mkdirSync('dist');
writeFileSync('dist/index.html', html);
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/sw.js', read('dist/sw.js').replace('__VERSION__', new Date().toISOString()));
console.log(`Listo: dist/index.html (${(html.length / 1e6).toFixed(2)} MB)`);
