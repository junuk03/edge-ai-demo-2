// script.js

let model = null;
let video = null;
let canvas = null;
let ctx = null;

let running = false;
let rafId = null;
let stream = null;

// FPS 계산용
let lastTime = performance.now();
let frames = 0;

// DOM 요소
let statusEl, scoreInput, scoreTextEl, fpsEl, startBtn, stopBtn;

// coco-ssd 모델 로딩
async function loadModel() {
  if (model) return;

  try {
    statusEl.textContent = "모델 로딩 중...";
    model = await cocoSsd.load({ base: "mobilenet_v2" });
    statusEl.textContent = "모델 로딩 완료!";
  } catch (err) {
    console.error("모델 로딩 실패:", err);
    statusEl.textContent = "모델 로딩 실패: 콘솔을 확인하세요.";
    throw err;
  }
}

// 💻 노트북/PC 기본 웹캠 사용
async function startCamera() {
  if (stream) return;

  try {
    // 여기서 기본 웹캠 사용 (후면/전면 구분 없이 가장 기본 장치)
    const mediaStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false
    });

    stream = mediaStream;
    video.srcObject = mediaStream;

    // 비디오 정보 로딩 기다리기
    await new Promise(resolve => {
      if (video.readyState >= 2) {
        resolve();
      } else {
        video.onloadedmetadata = () => resolve();
      }
    });

    await video.play();

    // 비디오 해상도에 맞게 캔버스 사이즈 조정
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

  } catch (err) {
    console.error("카메라 접근 실패:", err);
    statusEl.textContent = "카메라 접근 실패: 권한/장치 설정을 확인하세요.";
    throw err;
  }
}

// 카메라 끄기
function stopCamera() {
  if (stream) {
    stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
  if (video) {
    video.pause();
    video.srcObject = null;
  }
}

// FPS 업데이트
function updateFps() {
  const now = performance.now();
  frames++;
  if (now - lastTime >= 1000) {
    fpsEl.textContent = String(frames);
    frames = 0;
    lastTime = now;
  }
}

// 바운딩 박스 그리기
function draw(preds) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const threshold = Number(scoreInput.value);
  scoreTextEl.textContent = threshold.toFixed(2);

  ctx.font = "16px Arial";
  ctx.textBaseline = "top";

  preds.forEach(p => {
    if (p.score < threshold) return;

    const [x, y, w, h] = p.bbox;

    // 박스
    ctx.strokeStyle = "red";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    // 라벨
    const label = `${p.class} ${(p.score * 100).toFixed(1)}%`;
    const textWidth = ctx.measureText(label).width;
    const textHeight = 18;

    // 라벨 배경
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(x, y - textHeight, textWidth + 6, textHeight);

    // 텍스트
    ctx.fillStyle = "yellow";
    ctx.fillText(label, x + 3, y - textHeight + 2);
  });
}

// 메인 루프
function loop() {
  if (!running) return;

  updateFps();

  if (model && video.readyState === 4) {
    model
      .detect(video)
      .then(preds => {
        draw(preds);
        rafId = requestAnimationFrame(loop);
      })
      .catch(err => {
        console.error("detect 에러:", err);
        rafId = requestAnimationFrame(loop);
      });
  } else {
    rafId = requestAnimationFrame(loop);
  }
}

// 시작 버튼
async function handleStart() {
  if (running) return;

  try {
    await loadModel();
    await startCamera();
  } catch (e) {
    // 에러는 각 함수에서 statusEl에 표시됨
    return;
  }

  running = true;
  statusEl.textContent = "실행 중...";
  frames = 0;
  lastTime = performance.now();
  loop();
}

// 정지 버튼
function handleStop() {
  running = false;
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  stopCamera();

  if (ctx && canvas) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  fpsEl.textContent = "0";
  statusEl.textContent = "정지됨";
}

// DOM 준비되면 실행
document.addEventListener("DOMContentLoaded", () => {
  video = document.getElementById("webcam");
  canvas = document.getElementById("canvas");
  ctx = canvas.getContext("2d");

  statusEl = document.getElementById("status");
  scoreInput = document.getElementById("score");
  scoreTextEl = document.getElementById("scoreText");
  fpsEl = document.getElementById("fps");
  startBtn = document.getElementById("startBtn");
  stopBtn = document.getElementById("stopBtn");

  // 기본 캔버스 크기
  canvas.width = 640;
  canvas.height = 480;

  // 이벤트 연결
  startBtn.addEventListener("click", handleStart);
  stopBtn.addEventListener("click", handleStop);

  // 슬라이더 변경 시 텍스트 갱신
  scoreInput.addEventListener("input", () => {
    const v = Number(scoreInput.value);
    scoreTextEl.textContent = v.toFixed(2);
  });

  statusEl.textContent = "준비 완료. 시작 버튼을 눌러 주세요.";
});

// 페이지 닫을 때 카메라 정리
window.addEventListener("beforeunload", () => {
  stopCamera();
});
