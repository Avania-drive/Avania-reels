#!/bin/sh
# Instala (o pone al día) el motor de Avania Reels en este servidor. Se ejecuta una vez, como root:
#   sh /var/www/avania-reels/deploy/instalar-reels-motor.sh
set -e
R=/var/www/avania-reels
T=/srv/avania-reels

# Usuario propio: Claude Code trabaja como «avania-reels», que solo puede escribir en su carpeta y no ve las claves de Google
id avania-reels >/dev/null 2>&1 || useradd --system --create-home --home-dir $T/casa --shell /bin/bash avania-reels
install -d -o root -g root -m 755 $T $T/pedidos $T/biblioteca
install -d -o avania-reels -g avania-reels -m 700 $T/casa
install -d -m 700 /var/lib/avania-reels-editor      # permisos de Google: solo root (y el contenedor del Editor)
cp $R/motor/CLAUDE-raiz.md $T/CLAUDE.md

# Herramientas de edición: ffmpeg (ya está), Python con faster-whisper (transcripción), Pillow (gráficos) y OpenCV (caras)
command -v ffmpeg >/dev/null || apt-get install -y ffmpeg
python3 -c 'import ensurepip' 2>/dev/null || apt-get install -y python3-venv
[ -x $T/.venv/bin/python ] && $T/.venv/bin/python -m pip --version >/dev/null 2>&1 || { rm -rf $T/.venv; python3 -m venv $T/.venv; }
$T/.venv/bin/python -m pip install -q --upgrade faster-whisper pillow numpy opencv-python-headless
install -d -m 755 $T/modelos
[ -f $T/modelos/face_detection_yunet_2023mar.onnx ] || curl -fsSL -o $T/modelos/face_detection_yunet_2023mar.onnx https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
runuser -u avania-reels -- env HOME=$T/casa $T/.venv/bin/python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8')" >/dev/null

# Claude Code (el que edita). La sesión la inicia Pascual una vez: su - avania-reels  →  claude  →  /login
command -v claude >/dev/null || npm install -g @anthropic-ai/claude-code

# Publicación automática al día (incluye la puesta al día del motor)
install -m 755 $R/deploy/actualizar.sh /usr/local/bin/avania-reels-actualizar

# Servicio: se despierta con cada aviso; orden avania-reels-motor
install -m 755 $R/deploy/avania-reels-motor /usr/local/bin/avania-reels-motor
cp $R/deploy/avania-reels-motor.service $R/deploy/avania-reels-motor.path /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now avania-reels-motor.path
echo "Motor de Avania Reels instalado. Estado:"; avania-reels-motor estado
