(() => {
  const COLS = 10, ROWS = 20, BLOCK = 24;
  const boardCanvas = document.getElementById('board');
  const boardCtx = boardCanvas.getContext('2d');
  const nextCtx = document.getElementById('next').getContext('2d');
  const holdCtx = document.getElementById('hold').getContext('2d');

  const scoreEl = document.getElementById('score');
  const linesEl = document.getElementById('lines');
  const levelEl = document.getElementById('level');
  const statusEl = document.getElementById('status');
  const startBtn = document.getElementById('startBtn');

  const SHAPES = {
    I: [[1,1,1,1]],
    J: [[1,0,0],[1,1,1]],
    L: [[0,0,1],[1,1,1]],
    O: [[1,1],[1,1]],
    S: [[0,1,1],[1,1,0]],
    T: [[0,1,0],[1,1,1]],
    Z: [[1,1,0],[0,1,1]]
  };
  const COLORS = {
    I: '#00f0f0', J:'#0000f0', L:'#f0a000',
    O:'#f0f000', S:'#00f000', T:'#a000f0', Z:'#f00000'
  };

  const clone = (m) => m.map(r => r.slice());

  function rotate(matrix) {
    const h = matrix.length, w = matrix[0].length;
    const res = Array.from({length:w}, () => Array(h).fill(0));
    for (let r=0;r<h;r++) for (let c=0;c<w;c++) res[c][h-1-r] = matrix[r][c];
    return res;
  }

  let grid, current, curPos, nextQueue, holdPiece, holdLocked;
  let score=0, lines=0, level=1, dropInterval=800, dropTimer=0, lastTime=0;
  let running = false, paused = false;

  function makeGrid() {
    return Array.from({length:ROWS}, () => Array(COLS).fill(''));
  }

  function randPiece() {
    const keys = Object.keys(SHAPES);
    const k = keys[Math.floor(Math.random()*keys.length)];
    return { type: k, matrix: clone(SHAPES[k]) };
  }

  function spawn() {
    current = nextQueue.shift();
    if (!current) current = randPiece();
    nextQueue.push(randPiece());
    curPos = { x: Math.floor((COLS - current.matrix[0].length)/2), y: 0 };
    holdLocked = false;
    if (collides(current.matrix, curPos.x, curPos.y)) {
      running = false;
      statusEl.textContent = 'Game Over — press Start to play again';
    }
    renderNext();
  }

  function collides(matrix, x, y) {
    for (let r=0;r<matrix.length;r++) {
      for (let c=0;c<matrix[r].length;c++) {
        if (!matrix[r][c]) continue;
        const gx = x + c, gy = y + r;
        if (gx < 0 || gx >= COLS || gy >= ROWS) return true;
        if (gy >= 0 && grid[gy][gx]) return true;
      }
    }
    return false;
  }

  function lockPiece() {
    const m = current.matrix;
    for (let r=0;r<m.length;r++) {
      for (let c=0;c<m[r].length;c++) {
        if (!m[r][c]) continue;
        const gx = curPos.x + c, gy = curPos.y + r;
        if (gy >= 0 && gy < ROWS && gx >=0 && gx < COLS) grid[gy][gx] = current.type;
      }
    }
    clearLines();
    spawn();
  }

  function clearLines() {
    let cleared = 0;
    for (let r=ROWS-1;r>=0;r--) {
      if (grid[r].every(cell => cell !== '')) {
        grid.splice(r,1);
        grid.unshift(Array(COLS).fill(''));
        cleared++;
        r++;
      }
    }
    if (cleared) {
      lines += cleared;
      score += (cleared === 1 ? 100 : cleared === 2 ? 300 : cleared === 3 ? 500 : 800) * level;
      level = Math.floor(lines/10) + 1;
      dropInterval = Math.max(100, 800 - (level-1)*60);
      updateStats();
    }
  }

  function move(dx, dy) {
    if (!running) return;
    const nx = curPos.x + dx, ny = curPos.y + dy;
    if (!collides(current.matrix, nx, ny)) {
      curPos.x = nx; curPos.y = ny;
      return true;
    }
    return false;
  }

  function rotatePiece() {
    if (!running) return;
    const m = rotate(current.matrix);
    if (!collides(m, curPos.x, curPos.y)) { current.matrix = m; return; }
    for (let dx of [-1,1,-2,2]) {
      if (!collides(m, curPos.x+dx, curPos.y)) {
        curPos.x += dx;
        current.matrix = m;
        return;
      }
    }
  }

  function hardDrop() {
    if (!running) return;
    let drop = 0;
    while(!collides(current.matrix, curPos.x, curPos.y+1)) {
      curPos.y++; drop++;
    }
    score += drop * 2;
    lockPiece();
    updateStats();
  }

  function doHold() {
    if (!running || holdLocked) return;
    if (!holdPiece) {
      holdPiece = { type: current.type, matrix: clone(SHAPES[current.type]) };
      spawn();
    } else {
      const tmp = holdPiece;
      holdPiece = { type: current.type, matrix: clone(SHAPES[current.type]) };
      current = { type: tmp.type, matrix: clone(tmp.matrix) };
      curPos = { x: Math.floor((COLS - current.matrix[0].length)/2), y: 0 };
      if (collides(current.matrix, curPos.x, curPos.y)) {
        running = false;
        statusEl.textContent = 'Game Over';
      }
    }
    holdLocked = true;
    renderHold();
  }

  function softDrop() {
    if (!running) return;
    if (!move(0,1)) {
      lockPiece();
    } else {
      score += 1;
      updateStats();
    }
  }

  function updateStats() {
    scoreEl.textContent = score;
    linesEl.textContent = lines;
    levelEl.textContent = level;
  }

  function drawCell(ctx, x, y, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x*BLOCK, y*BLOCK, BLOCK-1, BLOCK-1);
    ctx.strokeStyle = '#00000055';
    ctx.strokeRect(x*BLOCK, y*BLOCK, BLOCK-1, BLOCK-1);
  }

  function render() {
    boardCtx.clearRect(0,0,boardCanvas.width,boardCanvas.height);
    for (let r=0;r<ROWS;r++) for (let c=0;c<COLS;c++) {
      const cell = grid[r][c];
      if (cell) drawCell(boardCtx, c, r, COLORS[cell]);
    }
    if (current) {
      const m = current.matrix;
      for (let r=0;r<m.length;r++) for (let c=0;c<m[r].length;c++) {
        if (!m[r][c]) continue;
        const gx = curPos.x + c, gy = curPos.y + r;
        if (gy >= 0) drawCell(boardCtx, gx, gy, COLORS[current.type]);
      }
    }
  }

  function renderMini(ctx, piece) {
    ctx.clearRect(0,0,ctx.canvas.width, ctx.canvas.height);
    if (!piece) return;
    const m = piece.matrix;
    const padX = Math.floor((ctx.canvas.width / BLOCK - m[0].length)/2);
    const padY = Math.floor((ctx.canvas.height / BLOCK - m.length)/2);
    for (let r=0;r<m.length;r++) for (let c=0;c<m[r].length;c++) {
      if (!m[r][c]) continue;
      ctx.fillStyle = COLORS[piece.type];
      ctx.fillRect((padX + c)*BLOCK/2, (padY + r)*BLOCK/2, BLOCK/2 - 1, BLOCK/2 - 1);
      ctx.strokeStyle = '#00000033';
      ctx.strokeRect((padX + c)*BLOCK/2, (padY + r)*BLOCK/2, BLOCK/2 - 1, BLOCK/2 - 1);
    }
  }

  function renderNext() { renderMini(nextCtx, nextQueue[0]); }
  function renderHold() { renderMini(holdCtx, holdPiece); }

  function loop(time=0) {
    if (!running) { render(); return; }
    const delta = time - lastTime;
    lastTime = time;
    dropTimer += delta;
    if (dropTimer > dropInterval) {
      if (!move(0,1)) lockPiece();
      dropTimer = 0;
    }
    render();
    requestAnimationFrame(loop);
  }

  document.addEventListener('keydown', (e) => {
    if (!running && e.code === 'Space') { start(); return; }
    if (!running) return;
    if (e.code === 'ArrowLeft') { move(-1,0); render(); }
    else if (e.code === 'ArrowRight') { move(1,0); render(); }
    else if (e.code === 'ArrowUp') { rotatePiece(); render(); }
    else if (e.code === 'ArrowDown') { softDrop(); render(); }
    else if (e.code === 'Space') { e.preventDefault(); hardDrop(); render(); }
    else if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') { doHold(); render(); }
  });

  function start() {
    grid = makeGrid();
    score = 0; lines = 0; level = 1; dropInterval = 800;
    nextQueue = [randPiece(), randPiece(), randPiece(), randPiece()];
    holdPiece = null; holdLocked = false;
    spawn();
    updateStats();
    statusEl.textContent = '';
    running = true;
    paused = false;
    lastTime = performance.now();
    requestAnimationFrame(loop);
    renderHold();
  }

  startBtn.addEventListener('click', start);

  function setupCanvasSizes(){
    boardCanvas.width = COLS * BLOCK;
    boardCanvas.height = ROWS * BLOCK;
    nextCtx.canvas.width = 5 * BLOCK;
    nextCtx.canvas.height = 5 * BLOCK;
    holdCtx.canvas.width = 5 * BLOCK;
    holdCtx.canvas.height = 5 * BLOCK;
  }
  setupCanvasSizes();

  grid = makeGrid();
  current = null;
  render();
  statusEl.textContent = 'Press Space to start / Start button';
})();
