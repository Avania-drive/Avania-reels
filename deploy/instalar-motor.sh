#!/bin/sh
# Instala (o pone al día) el motor EDIT AI en este servidor. Se ejecuta una vez, como root:
#   sh /var/www/avania-reels/deploy/instalar-motor.sh
set -e
R=/var/www/avania-reels
T=/srv/edit-ai

# Usuario propio: Claude Code trabaja como «editai», que solo puede escribir en su carpeta y no ve las claves de Google
id editai >/dev/null 2>&1 || useradd --system --create-home --home-dir $T/casa --shell /bin/bash editai
install -d -o root -g root -m 755 $T $T/pedidos $T/biblioteca
install -d -o editai -g editai -m 700 $T/casa
install -d -m 700 /var/lib/avania-reels-editor      # permisos de Google: solo root (y el contenedor del Editor)
cp $R/motor/CLAUDE-raiz.md $T/CLAUDE.md

# Herramientas de edición: ffmpeg (ya está), Python con faster-whisper (transcripción), Pillow (gráficos) y OpenCV (caras)
command -v ffmpeg >/dev/null || apt-get install -y ffmpeg
python3 -c 'import ensurepip' 2>/dev/null || apt-get install -y python3-venv
[ -x $T/.venv/bin/pip ] || { rm -rf $T/.venv; python3 -m venv $T/.venv; }
$T/.venv/bin/pip install -q --upgrade faster-whisper pillow numpy opencv-python-headless
install -d -m 755 $T/modelos
[ -f $T/modelos/face_detection_yunet_2023mar.onnx ] || curl -fsSL -o $T/modelos/face_detection_yunet_2023mar.onnx https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
runuser -u editai -- env HOME=$T/casa $T/.venv/bin/python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8')" >/dev/null

# Claude Code (el que edita). La sesión la inicia Pascual una vez: su - editai  →  claude  →  /login
command -v claude >/dev/null || npm install -g @anthropic-ai/claude-code

# Publicación automática al día (incluye la puesta al día del motor)
install -m 755 $R/deploy/actualizar.sh /usr/local/bin/avania-reels-actualizar

# Servicio: se despierta con cada aviso; orden avania-motor
install -m 755 $R/deploy/avania-motor /usr/local/bin/avania-motor
cp $R/deploy/avania-motor.service $R/deploy/avania-motor.path /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now avania-motor.path
echo "Motor EDIT AI instalado. Estado:"; avania-motor estado
