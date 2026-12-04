// Genera las miniaturas de los estilos (app/data/miniaturas/<CÓDIGO>.png): un fotograma de muestra 9:16 de cada estilo,
// hecho solo con HTML (tipografías, paletas e iconos del catálogo). Sin fotos de nadie: la persona es una silueta dibujada.
// Uso (en el servidor): node deploy/miniaturas/generar.mjs   — necesita Chromium de Playwright y salida a Google Fonts.
import { chromium } from '/usr/lib/node_modules/openclaw/node_modules/playwright-core/index.mjs';
import path from 'node:path';
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../app/data/miniaturas');
const FUENTES = 'Jost:wght@500;700&family=Cormorant+Garamond:ital,wght@1,600&family=Inter:wght@400;600;700;900&family=Bricolage+Grotesque:wght@800&family=Anton&family=Montserrat:wght@800;900&family=Instrument+Serif:ital@0;1&family=Playfair+Display:ital,wght@0,700;1,400&family=Poppins:wght@500;800&family=Archivo+Black&family=Mr+Dafoe';

// Silueta de la persona que habla (dibujo, no foto)
const persona = ({ piel = ['#e7c2a4', '#b98a6c'], ropa = ['#2b3442', '#121821'], x = 270, y = 0, escala = 1, desenfoque = 0, opacidad = 1 } = {}) => `
<svg class="persona" viewBox="0 0 540 960" style="filter:blur(${desenfoque}px);opacity:${opacidad}">
  <defs><radialGradient id="piel" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="${piel[0]}"/><stop offset="1" stop-color="${piel[1]}"/></radialGradient>
  <linearGradient id="ropa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ropa[0]}"/><stop offset="1" stop-color="${ropa[1]}"/></linearGradient>
  <linearGradient id="pelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a22"/><stop offset="1" stop-color="#1c140f"/></linearGradient></defs>
  <g transform="translate(${x - 270} ${y}) translate(270 960) scale(${escala}) translate(-270 -960)">
    <path d="M70 960 C80 760 160 690 270 690 C380 690 460 760 470 960Z" fill="url(#ropa)"/>
    <path d="M232 600 h76 v100 c-10 22 -66 22 -76 0z" fill="url(#piel)"/>
    <ellipse cx="270" cy="500" rx="104" ry="128" fill="url(#piel)"/>
    <path d="M166 486 C160 380 220 352 274 354 C340 356 384 392 376 488 C362 430 330 412 270 414 C214 416 182 440 166 486Z" fill="url(#pelo)"/>
  </g></svg>`;

const base = (fondo, dentro, extra = '') => `<div class="lienzo" style="background:${fondo}">${dentro}</div><style>${extra}</style>`;
const sub = (txt, est) => `<div class="sub" style="${est}">${txt}</div>`;

const ESTILOS = {
  R01: () => base('radial-gradient(120% 80% at 50% 30%, #1a1f29 0%, #060A10 70%)', persona({ ropa: ['#1b1b1b', '#050505'] }) + `
    <div class="caja-oro"><svg viewBox="0 0 24 24" width="54" height="54" fill="none" stroke="#D6BB7B" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l7 4v6c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg></div>
    <div class="tit-oro"><span>el</span> SECRETO</div>
    ${sub('que nadie te <b>cuenta</b>', "font-family:Jost;font-weight:700;color:#fff;font-size:40px")}`,
    `.tit-oro{position:absolute;top:120px;width:100%;text-align:center;font-family:Jost;font-weight:700;font-size:66px;letter-spacing:.08em;background:linear-gradient(90deg,#B99E57,#F9F3E0,#D6BB7B);-webkit-background-clip:text;color:transparent}
     .tit-oro span{font-family:'Cormorant Garamond';font-style:italic;font-weight:600;letter-spacing:0;text-transform:none}
     .caja-oro{position:absolute;top:240px;left:50%;transform:translateX(-50%);padding:16px;border:2px dashed #B99E57;border-radius:12px}
     .sub b{color:#D6BB7B}`),
  R02: () => base('radial-gradient(90% 60% at 50% 40%, #5e214f 0%, #090308 75%)', persona({ desenfoque: 0 }) + `
    <div class="tarj" style="top:110px;left:40px">📈 <b>+38 %</b><small>pacientes este mes</small></div>
    <div class="tarj" style="top:230px;right:40px;transform:rotate(3deg)">⚡ Automático<small>sin tocar nada</small></div>
    ${sub('esto <b>funciona</b> así', "font-family:Inter;font-weight:900;color:#fff;font-size:44px")}`,
    `.tarj{position:absolute;background:#571e49cc;border:1px solid #FF3C7E66;box-shadow:0 0 40px #FF3C7E44;border-radius:22px;padding:16px 22px;color:#fff;font:700 30px Inter;display:grid;gap:2px;backdrop-filter:blur(6px)}
     .tarj small{font:400 18px Inter;color:#f7c7da}.tarj b{color:#FF3C7E}.sub b{color:#FF3C7E}`),
  R03: () => base('linear-gradient(180deg,#e6d6ba 0%,#D8C6A6 100%)', `<div class="luz"></div>` + persona({ ropa: ['#A08860', '#6d5a3c'] }) + `
    <div class="nota-b">3 claves<br><span>para elegir bien</span></div>
    ${sub('la <b>primera</b> es la luz', "font-family:'Bricolage Grotesque';font-weight:800;color:#1C1A12;font-size:44px;text-shadow:none")}`,
    `.luz{position:absolute;inset:0;background:radial-gradient(40% 35% at 85% 10%,#fff6dfcc,transparent 70%),radial-gradient(30% 25% at 10% 60%,#ffd9a855,transparent 70%)}
     .nota-b{position:absolute;top:120px;left:40px;background:#EADCC4;border-radius:20px;padding:18px 24px;font:800 46px 'Bricolage Grotesque';color:#1C1A12;box-shadow:0 10px 30px #1C1A1222;transform:rotate(-2deg)}
     .nota-b span{font:400 24px Inter;color:#A08860}.sub b{color:#B5422D}`),
  R04: () => base('radial-gradient(100% 70% at 50% 35%, #1b2030 0%, #05070c 75%)', persona() + `
    <svg class="neon" viewBox="0 0 24 24" width="120" height="120" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9z"/></svg>
    <div class="grande">NO HAGAS<br>ESTO</div>
    ${sub('el error <b>número uno</b>', "font-family:Montserrat;font-weight:800;color:#fff;font-size:42px")}`,
    `.grande{position:absolute;top:90px;width:100%;text-align:center;font:72px/0.95 Anton;color:#fff;letter-spacing:.02em;text-shadow:0 0 18px #ffffff88}
     .neon{position:absolute;top:270px;right:60px;filter:drop-shadow(0 0 8px #fff) drop-shadow(0 0 18px #7cc7ff)}.sub b{color:#ffe14d}`),
  R05: () => base('#000', persona({ ropa: ['#151515', '#000'] }) + `
    <div class="palabra">miedo</div>
    ${sub('A NADIE LE GUSTA', "font-family:Inter;font-weight:900;color:#fff;font-size:40px;letter-spacing:.02em")}`,
    `.palabra{position:absolute;top:120px;width:100%;text-align:center;font:italic 150px 'Instrument Serif';color:#FF6812;text-shadow:0 0 40px #FF681255}`),
  R06: () => base('#20242c', `<div class="zoom">${persona({ escala: 1.35, y: 60 })}</div>
    <div class="visor"><i></i><i></i><i></i><i></i><span>● REC</span></div>
    <div class="tit-ed">Lo que <em>cambia</em> todo</div>
    ${sub('mira <b>esto</b> de cerca', "font-family:Poppins;font-weight:500;color:#fff;font-size:38px")}`,
    `.zoom{position:absolute;inset:0;overflow:hidden}.zoom .persona{transform:scale(1.15)}
     .visor{position:absolute;inset:60px 40px 120px;}.visor i{position:absolute;width:48px;height:48px;border:4px solid #fff}
     .visor i:nth-child(1){top:0;left:0;border-right:0;border-bottom:0}.visor i:nth-child(2){top:0;right:0;border-left:0;border-bottom:0}
     .visor i:nth-child(3){bottom:0;left:0;border-right:0;border-top:0}.visor i:nth-child(4){bottom:0;right:0;border-left:0;border-top:0}
     .visor span{position:absolute;top:12px;left:64px;font:600 22px Inter;color:#ff4d4d}
     .tit-ed{position:absolute;top:130px;width:100%;text-align:center;font:700 54px 'Playfair Display';color:#fff}.tit-ed em{font-weight:400}.sub b{color:#ffd166}`),
  R07: () => base('linear-gradient(160deg,#3b1d8f 0%,#0b0b1a 60%)', `<div class="rayas"></div>` + persona({ ropa: ['#ff5a5f', '#a3262a'] }) + `
    <div class="glitch" data-t="BOOM">BOOM</div><div class="emoji">🔥</div><div class="emoji e2">💥</div>
    ${sub('y de <b>repente</b>…', "font-family:Poppins;font-weight:800;color:#fff;font-size:44px")}`,
    `.rayas{position:absolute;inset:0;background:repeating-conic-gradient(from 0deg at 50% 45%,#ffffff10 0 4deg,transparent 4deg 14deg)}
     .glitch{position:absolute;top:120px;width:100%;text-align:center;font:800 120px Poppins;color:#fff;text-shadow:-6px 0 #00e5ff,6px 0 #ff2d75}
     .emoji{position:absolute;top:300px;left:50px;font-size:90px;transform:rotate(-14deg)}.e2{left:auto;right:50px;top:360px;transform:rotate(12deg)}.sub b{color:#ffe14d}`),
  R08: () => base('#000', persona({ ropa: ['#1f6feb', '#0b3a8a'] }) + `
    <div class="sand"><i>la clave</i><b>VENDER</b><i class="d">sin parecerlo</i></div>
    <div class="tarjeta">+120</div>
    ${sub('eso es lo que <b>buscas</b>', "font-family:Montserrat;font-weight:800;color:#fff;font-size:42px;text-transform:lowercase")}`,
    `.sand{position:absolute;top:56px;left:0;right:0;text-align:center;line-height:.9}
     .sand b{display:block;font:900 118px Montserrat;color:#F2E205;letter-spacing:-.02em;text-shadow:0 6px 30px #000}
     .sand i{display:block;font:56px 'Mr Dafoe';color:#fff;text-align:left;padding-left:70px}.sand i.d{text-align:right;padding-right:60px}
     .tarjeta{position:absolute;top:420px;right:14px;padding:10px 16px;border-radius:22px;background:radial-gradient(circle,#4de3f5,#15CFE6);box-shadow:0 0 30px #15CFE6;font:44px 'Archivo Black';color:#fff;border:4px solid #3CC24A}
     .sub b{color:#F2E205}`),
  R09: () => base('#0b0d12', persona({ desenfoque: 7, opacidad: .9, ropa: ['#1f6feb', '#0b3a8a'] }) + `
    <div class="cristal" style="top:300px;left:28px">🦷</div><div class="cristal" style="top:250px;right:30px">✨</div><div class="cristal p" style="top:470px;right:36px">💬</div>
    <div class="sand2">NATURAL</div>
    ${sub('y se <b>nota</b>', "font-family:Montserrat;font-weight:800;color:#fff;font-size:44px;text-transform:lowercase")}`,
    `.cristal{position:absolute;width:118px;height:118px;border-radius:30px;display:grid;place-items:center;font-size:58px;background:linear-gradient(140deg,#ffffff55,#ffffff12);border:2px solid #ffffffaa;box-shadow:inset 0 2px 10px #ffffff66,0 18px 40px #0008;backdrop-filter:blur(10px)}
     .cristal.p{width:96px;height:96px;font-size:46px}
     .sand2{position:absolute;top:96px;width:100%;text-align:center;font:900 100px Montserrat;color:#fff;letter-spacing:-.02em;text-shadow:0 8px 40px #000}.sub b{color:#F2E205}`),
  R10: () => base('radial-gradient(100% 70% at 50% 30%, #2a1840 0%, #121018 70%)', `
    <div class="panel"><div class="barra"></div><div class="grafica">${[40, 70, 55, 95, 120, 160].map(h => `<i style="height:${h}px"></i>`).join('')}</div><div class="cod">auto.reply( <b>"sí"</b> )</div></div>
    <div class="tit-t">IA que<br><span>responde sola</span></div>
    ${sub('24 h · 7 días', "font-family:Inter;font-weight:700;color:#E9DDE9;font-size:38px")}`,
    `.panel{position:absolute;top:330px;left:50px;right:50px;height:360px;border-radius:24px;background:#1b1724;border:1px solid #9B35C055;box-shadow:0 0 60px #9B35C033;padding:22px}
     .barra{height:14px;width:60%;border-radius:7px;background:linear-gradient(90deg,#9B35C0,#FF8A00)}
     .grafica{display:flex;align-items:flex-end;gap:16px;height:190px;margin:26px 0}.grafica i{flex:1;border-radius:8px 8px 0 0;background:linear-gradient(#FF8A00,#9B35C0)}
     .cod{font:600 26px 'Courier New',monospace;color:#E9DDE9}.cod b{color:#FF8A00}
     .tit-t{position:absolute;top:110px;width:100%;text-align:center;font:900 66px/1 Inter;color:#E9DDE9}.tit-t span{background:linear-gradient(90deg,#9B35C0,#FF8A00);-webkit-background-clip:text;color:transparent}`),
  E01: () => base('#F3EEE6', `
    <div class="yt"><div class="yt-in">${persona({ ropa: ['#0b1d2c', '#13293d'] })}<div class="yt-tit">¿CUÁNTO <b>CUESTA</b><br>UN IMPLANTE?</div><div class="yt-ico">🦷</div></div></div>
    <div class="rot">YouTube · 16:9</div><div class="marca">AVANIA <span>Clinical</span></div>`,
    `.yt{position:absolute;top:300px;left:20px;right:20px;aspect-ratio:16/9;border-radius:18px;overflow:hidden;box-shadow:0 20px 50px #0b1d2c33}
     .yt-in{position:absolute;inset:0;background:linear-gradient(120deg,#F3EEE6 0%,#e7f4f3 100%)}
     .yt-in .persona{position:absolute;width:62%;height:auto;left:auto;right:-30px;top:-40px;bottom:auto;inset:auto -40px -10px auto}
     .yt-tit{position:absolute;left:22px;top:40px;font:44px/1 Anton;color:#0b1d2c}.yt-tit b{color:#00aca6;font-weight:400}
     .yt-ico{position:absolute;left:30px;bottom:24px;font-size:56px;filter:drop-shadow(0 6px 8px #0003)}
     .rot{position:absolute;top:620px;width:100%;text-align:center;font:600 24px Inter;color:#007a76}
     .marca{position:absolute;top:130px;width:100%;text-align:center;font:700 40px Inter;color:#0b1d2c;letter-spacing:.06em}.marca span{color:#00aca6}`),
  E02: () => base('linear-gradient(180deg,#F3EEE6,#e9e1d4)', persona({ ropa: ['#00aca6', '#007a76'] }) + `
    <div class="cartel">3 SEÑALES<br><b>DE ALARMA</b></div>
    ${sub('en tus <b>encías</b>', "font-family:Inter;font-weight:600;color:#fff;font-size:40px;background:#0b1d2ccc;padding:10px 22px;border-radius:14px;width:auto;left:50%;right:auto;transform:translateX(-50%);white-space:nowrap")}`,
    `.cartel{position:absolute;top:110px;width:100%;text-align:center;font:76px/0.95 Anton;color:#0b1d2c}.cartel b{color:#00aca6;font-weight:400}.sub b{color:#2FD1C8}`),
  E03: () => base('radial-gradient(110% 80% at 50% 35%, #1c1a14 0%, #060A10 70%)', persona({ ropa: ['#111', '#000'] }) + `
    <div class="bf">BLACK<br>FRIDAY</div><div class="oferta"><span>solo esta semana</span><b>-30 %</b></div>
    ${sub('en tu <b>tratamiento</b>', "font-family:Jost;font-weight:700;color:#fff;font-size:40px")}`,
    `.bf{position:absolute;top:100px;width:100%;text-align:center;font:700 88px/0.95 Jost;letter-spacing:.06em;background:linear-gradient(90deg,#B99E57,#F9F3E0,#D6BB7B);-webkit-background-clip:text;color:transparent}
     .oferta{position:absolute;top:320px;right:40px;padding:16px 22px;border:2px solid #B99E57;border-radius:16px;background:#060A10cc;display:grid;text-align:center}
     .oferta span{font:italic 600 26px 'Cormorant Garamond';color:#D9C08A}.oferta b{font:700 54px Jost;color:#F9F3E0}.sub b{color:#D6BB7B}`),
  E00: () => base('linear-gradient(180deg,#3b4450,#1d232b)', persona() + `
    ${sub('lo más <b>importante</b>', "font-family:Montserrat;font-weight:800;color:#fff;font-size:46px")}`,
    `.sub b{background:#ffe14d;color:#111;padding:0 8px;border-radius:6px}`),
};

const pagina = cuerpo => `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${FUENTES}&display=block">
<style>html,body{margin:0;width:540px;height:960px;overflow:hidden;background:#000}
.lienzo{position:relative;width:540px;height:960px;overflow:hidden}
.persona{position:absolute;inset:0;width:100%;height:100%}
.sub{position:absolute;top:745px;left:0;right:0;text-align:center;text-shadow:0 4px 18px #000a;padding:0 30px}
</style></head><body>${cuerpo}</body></html>`;

const b = await chromium.launch({ executablePath: '/root/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1 });
for (const [cod, f] of Object.entries(ESTILOS)) {
  await p.setContent(pagina(f()), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(OUT, cod + '.png') });
  console.log('✓', cod);
}
await b.close();
