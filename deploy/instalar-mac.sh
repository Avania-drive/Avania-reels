#!/bin/bash
# Avania Reels · instala (o pone al día) el motor en un Mac (Mac Mini, MacBook…). Se ejecuta en el Terminal del Mac, con tu usuario normal:
#
#   curl -fsSL https://raw.githubusercontent.com/Avania-drive/Avania-reels/main/deploy/instalar-mac.sh | bash
#
# Qué hace: instala las herramientas (Homebrew: node, ffmpeg, python), baja el motor en ~/AvaniaReels, prepara Python
# (faster-whisper, Pillow, OpenCV), instala Claude Code, empareja el Mac con reels.goavania.com (código de Ajustes del
# Editor) y deja el motor arrancado siempre (launchd: arranca al encender el Mac y se levanta solo si se cae).
# La llave del Mac se guarda en el Llavero. El permiso de Google Drive sigue solo en el servidor.
set -e
SERVIDOR="${AVANIA_REELS_SERVIDOR:-https://reels.goavania.com}"
REPO=https://github.com/Avania-drive/Avania-reels.git
T="$HOME/AvaniaReels"
C="$T/codigo"
M="$T/.motor"
ETQ=com.avania.reels-motor
PLIST="$HOME/Library/LaunchAgents/$ETQ.plist"
paso() { printf '\n\033[1;36m▸ %s\033[0m\n' "$1"; }
pregunta() { local r; read -r -p "$1 " r </dev/tty; echo "$r"; }

[ "$(uname)" = Darwin ] || { echo "Esto es para un Mac (macOS)."; exit 1; }
[ "$(id -u)" != 0 ] || { echo "Ejecútalo con tu usuario normal, sin sudo."; exit 1; }

paso "1/7 · Herramientas (Homebrew)"
if ! command -v brew >/dev/null; then
  [ -x /opt/homebrew/bin/brew ] && eval "$(/opt/homebrew/bin/brew shellenv)"
fi
if ! command -v brew >/dev/null; then
  echo "Falta Homebrew. Instálalo con la orden de https://brew.sh (te pedirá la contraseña del Mac) y vuelve a lanzar este instalador."
  exit 1
fi
BREW="$(brew --prefix)"
for p in node ffmpeg python@3.12 git; do brew list --versions "$p" >/dev/null 2>&1 || brew install "$p"; done
# El «ffmpeg» de Homebrew viene sin zimg (zscale) desde 2025; para pasar a SDR los vídeos HDR del iPhone hace falta «ffmpeg-full».
if ! ffmpeg -hide_banner -filters 2>/dev/null | grep -q ' zscale '; then
  brew list --versions ffmpeg-full >/dev/null 2>&1 || brew install ffmpeg-full || echo "Aviso: no se pudo instalar ffmpeg-full; los vídeos HDR del iPhone no se podrán editar en este Mac."
fi
PY="$BREW/opt/python@3.12/bin/python3.12"

paso "2/7 · Motor de Avania Reels en $T"
mkdir -p "$T/pedidos" "$T/biblioteca" "$T/modelos"
mkdir -p "$M" && chmod 700 "$M"
if [ -d "$C/.git" ]; then git -C "$C" pull -q --ff-only; else git clone -q "$REPO" "$C"; fi
cp "$C/motor/CLAUDE-raiz.md" "$T/CLAUDE.md"

paso "3/7 · Python para transcribir y hacer gráficos (tarda unos minutos la primera vez)"
[ -x "$T/.venv/bin/python" ] || "$PY" -m venv "$T/.venv"
"$T/.venv/bin/python" -m pip install -q --upgrade pip
"$T/.venv/bin/python" -m pip install -q --upgrade faster-whisper pillow numpy opencv-python-headless
[ -f "$T/modelos/face_detection_yunet_2023mar.onnx" ] || curl -fsSL -o "$T/modelos/face_detection_yunet_2023mar.onnx" https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
"$T/.venv/bin/python" -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8')" >/dev/null

paso "4/7 · Claude Code"
command -v claude >/dev/null || npm install -g @anthropic-ai/claude-code
CLAUDE_BIN="$(command -v claude)"

paso "5/7 · Emparejar este Mac con $SERVIDOR"
if [ -f "$M/equipo.json" ] && security find-generic-password -s avania-reels-motor -a equipo >/dev/null 2>&1 && [ "$1" != "--emparejar" ]; then
  echo "Ya estaba emparejado (para emparejarlo otra vez: añade --emparejar al final de la orden)."
else
  echo "En el Editor (reels.goavania.com/editor) → Ajustes → «Motor en tus Mac» → «Añadir un Mac» te sale un código."
  CODIGO="$(pregunta 'Escribe aquí ese código:')"
  NOMBRE="$(scutil --get ComputerName 2>/dev/null || echo 'Mac')"
  RESP="$(curl -fsS -X POST -H 'Content-Type: application/json' --data "$(node -e 'console.log(JSON.stringify({codigo:process.argv[1],nombre:process.argv[2]}))' "$CODIGO" "$NOMBRE")" "$SERVIDOR/editor/equipo/emparejar")" \
    || { echo "El servidor no acepta el código (¿caducado o mal escrito?). Pide otro en Ajustes y vuelve a lanzar el instalador."; exit 1; }
  LLAVE="$(printf '%s' "$RESP" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>process.stdout.write(JSON.parse(d).llave||""))')"
  [ -n "$LLAVE" ] || { echo "El servidor no ha dado la llave."; exit 1; }
  security add-generic-password -U -s avania-reels-motor -a equipo -l "Avania Reels · motor del Mac" -w "$LLAVE"
  unset LLAVE RESP
  node -e 'require("fs").writeFileSync(process.argv[1], JSON.stringify({servidor:process.argv[2],nombre:process.argv[3]},null,2))' "$M/equipo.json" "$SERVIDOR" "$NOMBRE"
  chmod 600 "$M/equipo.json"
  echo "Emparejado como «$NOMBRE»."
fi

paso "6/7 · Orden avania-reels-motor y arranque automático"
cat > "$BREW/bin/avania-reels-motor" <<EOF
#!/bin/bash
# avania-reels-motor [estado | procesar | prueba]   (escuchar: lo usa launchd)
export PATH="$BREW/bin:/usr/bin:/bin:/usr/sbin:/sbin"
[ "\$1" = escuchar ] && git -C "$C" pull -q --ff-only 2>/dev/null
exec "$BREW/bin/node" "$C/motor/motor.mjs" "\$@"
EOF
chmod 755 "$BREW/bin/avania-reels-motor"
mkdir -p "$HOME/Library/LaunchAgents"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$ETQ</string>
  <key>ProgramArguments</key><array><string>$BREW/bin/avania-reels-motor</string><string>escuchar</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>15</integer>
  <key>ProcessType</key><string>Interactive</string>
  <key>EnvironmentVariables</key><dict>
    <key>PATH</key><string>$BREW/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>MOTOR_CLAUDE</key><string>$CLAUDE_BIN</string>
    <key>LANG</key><string>es_ES.UTF-8</string>
  </dict>
  <key>StandardOutPath</key><string>$T/motor.log</string>
  <key>StandardErrorPath</key><string>$T/motor.log</string>
</dict></plist>
EOF
launchctl bootout "gui/$(id -u)/$ETQ" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"

paso "7/7 · Que el Mac no se duerma"
echo "Mientras edita, el motor ya impide que el Mac se duerma. Pero si se duerme sin trabajo, los pedidos esperan a que lo despiertes."
R="$(pregunta '¿Quieres que este Mac no se duerma nunca con corriente (la pantalla sí se apaga)? Te pedirá la contraseña del Mac. [s/n]')"
case "$R" in s|S|si|sí|Sí) sudo pmset -c sleep 0 disksleep 0 && echo "Hecho.";; *) echo "Lo dejo como estaba.";; esac

echo
if [ -d "$HOME/.claude" ] && "$CLAUDE_BIN" -p "Responde solo: listo" >/dev/null 2>&1 </dev/null; then
  echo "✓ Claude Code tiene la sesión iniciada."
else
  echo "Falta un paso (solo una vez): escribe  claude  , dentro escribe  /login  , entra con tu cuenta de Claude y sal con  /exit ."
fi
echo "✓ Motor instalado en este Mac. En el Editor, Ajustes → «Motor en tus Mac» tiene que salir «conectado»."
echo "  Comprobación completa: avania-reels-motor prueba     ·     Registro: $T/motor.log"
