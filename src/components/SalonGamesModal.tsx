import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, RotateCcw, Trophy, Users, X } from 'lucide-react';
import type { UserProfile } from '../types.ts';

export type SalonGameTab = 'chess' | 'pingpong' | 'tictactoe';

export interface GameSyncPayload {
  game: SalonGameTab;
  channelId: string;
  fromUserId: string;
  action: string;
  data: Record<string, unknown>;
}

// =========================================================================
// Chess helpers + Smart Tactical Bot
// =========================================================================
type PieceColor = 'w' | 'b';
type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
interface ChessPiece {
  color: PieceColor;
  type: PieceType;
}
type ChessBoard = (ChessPiece | null)[][];

const PIECE_GLYPHS: Record<PieceColor, Record<PieceType, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

const PIECE_VALUE: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function createInitialBoard(): ChessBoard {
  const back: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: ChessBoard = Array.from({ length: 8 }, () => Array<ChessPiece | null>(8).fill(null));
  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', type: back[c] };
    board[1][c] = { color: 'b', type: 'p' };
    board[6][c] = { color: 'w', type: 'p' };
    board[7][c] = { color: 'w', type: back[c] };
  }
  return board;
}

function cloneBoard(b: ChessBoard): ChessBoard {
  return b.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function getPseudoMoves(board: ChessBoard, r: number, c: number): [number, number][] {
  const piece = board[r][c];
  if (!piece) return [];
  const moves: [number, number][] = [];
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    if (inBounds(r + dir, c) && !board[r + dir][c]) {
      moves.push([r + dir, c]);
      if (r === startRow && !board[r + dir * 2][c]) {
        moves.push([r + dir * 2, c]);
      }
    }
    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc]?.color === enemy) {
        moves.push([nr, nc]);
      }
    }
  } else if (piece.type === 'n') {
    const jumps = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    for (const [dr, dc] of jumps) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc]?.color !== piece.color) moves.push([nr, nc]);
    }
  } else if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && board[nr][nc]?.color !== piece.color) moves.push([nr, nc]);
      }
    }
  } else {
    const dirs: [number, number][] = [];
    if (piece.type === 'b' || piece.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    if (piece.type === 'r' || piece.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const target = board[nr][nc];
        if (!target) {
          moves.push([nr, nc]);
        } else {
          if (target.color === enemy) moves.push([nr, nc]);
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  }
  return moves;
}

function isKingInCheck(board: ChessBoard, color: PieceColor): boolean {
  let kr = -1;
  let kc = -1;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        kr = r;
        kc = c;
      }
    }
  }
  if (kr === -1) return true;
  const enemy: PieceColor = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.color !== enemy) continue;
      if (getPseudoMoves(board, r, c).some(([mr, mc]) => mr === kr && mc === kc)) return true;
    }
  }
  return false;
}

function getLegalMoves(board: ChessBoard, r: number, c: number): [number, number][] {
  const piece = board[r][c];
  if (!piece) return [];
  return getPseudoMoves(board, r, c).filter(([nr, nc]) => {
    const next = cloneBoard(board);
    next[nr][nc] = next[r][c];
    next[r][c] = null;
    if (next[nr][nc]?.type === 'p' && (nr === 0 || nr === 7)) {
      next[nr][nc] = { color: piece.color, type: 'q' };
    }
    return !isKingInCheck(next, piece.color);
  });
}

function hasAnyLegalMove(board: ChessBoard, color: PieceColor): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.color === color && getLegalMoves(board, r, c).length > 0) return true;
    }
  }
  return false;
}

function evaluateBoard(board: ChessBoard): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const centerBonus = (3.5 - Math.abs(3.5 - r)) * 6 + (3.5 - Math.abs(3.5 - c)) * 6;
      const val = PIECE_VALUE[p.type] + (p.type === 'k' ? 0 : centerBonus);
      score += p.color === 'b' ? val : -val;
    }
  }
  return score;
}

function pickBestBotMove(board: ChessBoard): { fr: number; fc: number; tr: number; tc: number } | null {
  const candidates: { fr: number; fc: number; tr: number; tc: number; score: number }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== 'b') continue;
      const legal = getLegalMoves(board, r, c);
      for (const [nr, nc] of legal) {
        const next = cloneBoard(board);
        next[nr][nc] = next[r][c];
        next[r][c] = null;
        if (next[nr][nc]?.type === 'p' && nr === 7) {
          next[nr][nc] = { color: 'b', type: 'q' };
        }
        // 1-ply lookahead minimizing White's best immediate capture reply
        let bestReply = -Infinity;
        let whiteHasMoves = false;
        for (let wr = 0; wr < 8; wr++) {
          for (let wc = 0; wc < 8; wc++) {
            const wp = next[wr][wc];
            if (!wp || wp.color !== 'w') continue;
            for (const [wnr, wnc] of getLegalMoves(next, wr, wc)) {
              whiteHasMoves = true;
              const afterW = cloneBoard(next);
              afterW[wnr][wnc] = afterW[wr][wc];
              afterW[wr][wc] = null;
              const replyScore = -evaluateBoard(afterW);
              if (replyScore > bestReply) bestReply = replyScore;
            }
          }
        }
        let moveScore: number;
        if (!whiteHasMoves) {
          moveScore = isKingInCheck(next, 'w') ? 100000 : 0;
        } else {
          moveScore = -bestReply + (Math.random() * 18 - 9);
        }
        candidates.push({ fr: r, fc: c, tr: nr, tc: nc, score: moveScore });
      }
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

// =========================================================================
// Tic-Tac-Toe helper
// =========================================================================
const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkTttWinner(cells: (string | null)[]): { winner: string | null; line: number[] } {
  for (const line of TTT_LINES) {
    const [a, b, c] = line;
    if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) {
      return { winner: cells[a], line };
    }
  }
  return { winner: null, line: [] };
}

function pickTttBotMove(cells: (string | null)[]): number {
  const empty = cells.map((v, i) => (v ? -1 : i)).filter((i) => i !== -1);
  if (empty.length === 0) return -1;
  // Win if possible
  for (const i of empty) {
    const c = [...cells];
    c[i] = 'O';
    if (checkTttWinner(c).winner === 'O') return i;
  }
  // Block player win
  for (const i of empty) {
    const c = [...cells];
    c[i] = 'X';
    if (checkTttWinner(c).winner === 'X') return i;
  }
  if (empty.includes(4)) return 4;
  return empty[Math.floor(Math.random() * empty.length)];
}

export function SalonGamesModal({
  initialTab,
  channelId,
  me,
  users,
  lastGameEvent,
  onSendGameEvent,
  onClose,
}: {
  initialTab: SalonGameTab;
  channelId: string;
  me: UserProfile;
  users: UserProfile[];
  lastGameEvent: GameSyncPayload | null;
  onSendGameEvent: (game: SalonGameTab, action: string, data: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<SalonGameTab>(initialTab);

  // ---- CHESS STATE ----
  const [board, setBoard] = useState<ChessBoard>(() => createInitialBoard());
  const [turn, setTurn] = useState<PieceColor>('w');
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [lastMove, setLastMove] = useState<{ fr: number; fc: number; tr: number; tc: number } | null>(null);
  const [capturedW, setCapturedW] = useState<string[]>([]);
  const [capturedB, setCapturedB] = useState<string[]>([]);
  const [chessMode, setChessMode] = useState<'bot' | 'local' | 'w' | 'b'>('bot');
  const [chessOpponent, setChessOpponent] = useState<string | null>(null);
  const [botThinking, setBotThinking] = useState(false);

  // ---- TIC TAC TOE STATE ----
  const [tttCells, setTttCells] = useState<(string | null)[]>(Array(9).fill(null));
  const [tttTurn, setTttTurn] = useState<'X' | 'O'>('X');
  const [tttMode, setTttMode] = useState<'bot' | 'local' | 'X' | 'O'>('bot');
  const [tttOpponent, setTttOpponent] = useState<string | null>(null);

  // ---- PING PONG STATE ----
  const [ppMode, setPpMode] = useState<'bot' | 'multi'>('bot');
  const [ppScores, setPpScores] = useState<{ left: number; right: number }>({ left: 0, right: 0 });
  const [ppRally, setPpRally] = useState(0);
  const [ppWinner, setPpWinner] = useState<string | null>(null);
  const [ppRole, setPpRole] = useState<'left' | 'right'>('left');
  const [ppOpponent, setPpOpponent] = useState<string | null>(null);
  const ppCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ppStateRef = useRef({
    bx: 320,
    by: 190,
    vx: 3.9,
    vy: 2.2,
    ly: 155,
    ry: 155,
    leftScore: 0,
    rightScore: 0,
    rally: 0,
    lastSync: 0,
    pausedUntil: 0,
  });

  const applyChessMove = useCallback((fr: number, fc: number, tr: number, tc: number) => {
    setBoard((prev) => {
      const next = cloneBoard(prev);
      const moving = next[fr][fc];
      if (!moving) return prev;
      const cap = next[tr][tc];
      if (cap) {
        const glyph = PIECE_GLYPHS[cap.color][cap.type];
        if (cap.color === 'w') setCapturedW((old) => [...old, glyph]);
        else setCapturedB((old) => [...old, glyph]);
      }
      next[tr][tc] = moving;
      next[fr][fc] = null;
      if (moving.type === 'p' && (tr === 0 || tr === 7)) {
        next[tr][tc] = { color: moving.color, type: 'q' };
      }
      return next;
    });
    setLastMove({ fr, fc, tr, tc });
    setTurn((t) => (t === 'w' ? 'b' : 'w'));
    setSelected(null);
  }, []);

  const resetChess = useCallback((broadcast: boolean) => {
    setBoard(createInitialBoard());
    setTurn('w');
    setSelected(null);
    setLastMove(null);
    setCapturedW([]);
    setCapturedB([]);
    setBotThinking(false);
    if (broadcast) onSendGameEvent('chess', 'reset', {});
  }, [onSendGameEvent]);

  // Automatic Chess Bot turn (Black) when in 'bot' mode
  useEffect(() => {
    if (tab !== 'chess' || chessMode !== 'bot' || turn !== 'b') return;
    if (!hasAnyLegalMove(board, 'b')) return;
    setBotThinking(true);
    const timer = window.setTimeout(() => {
      const move = pickBestBotMove(board);
      setBotThinking(false);
      if (move) {
        applyChessMove(move.fr, move.fc, move.tr, move.tc);
      }
    }, 420);
    return () => clearTimeout(timer);
  }, [tab, chessMode, turn, board, applyChessMove]);

  // Automatic Tic-Tac-Toe Bot turn ('O') when in 'bot' mode
  useEffect(() => {
    if (tab !== 'tictactoe' || tttMode !== 'bot' || tttTurn !== 'O') return;
    if (checkTttWinner(tttCells).winner || tttCells.every(Boolean)) return;
    const timer = window.setTimeout(() => {
      const pick = pickTttBotMove(tttCells);
      if (pick >= 0) {
        setTttCells((prev) => {
          if (prev[pick]) return prev;
          const next = [...prev];
          next[pick] = 'O';
          return next;
        });
        setTttTurn('X');
      }
    }, 340);
    return () => clearTimeout(timer);
  }, [tab, tttMode, tttTurn, tttCells]);

  // Listen for incoming multiplayer game events across ALL 3 games
  useEffect(() => {
    if (!lastGameEvent) return;
    if (lastGameEvent.fromUserId === me.id) return;
    const { game, action, data, fromUserId } = lastGameEvent;
    if (game === 'chess') {
      if (action === 'move') {
        const fr = Number(data.fr);
        const fc = Number(data.fc);
        const tr = Number(data.tr);
        const tc = Number(data.tc);
        if ([fr, fc, tr, tc].every((n) => Number.isInteger(n) && n >= 0 && n < 8)) {
          applyChessMove(fr, fc, tr, tc);
          setChessOpponent(fromUserId);
        }
      } else if (action === 'claim') {
        setChessOpponent(fromUserId);
      } else if (action === 'reset') {
        resetChess(false);
      }
    } else if (game === 'tictactoe') {
      if (action === 'move') {
        const idx = Number(data.idx);
        const mark = data.mark === 'X' ? 'X' : 'O';
        if (Number.isInteger(idx) && idx >= 0 && idx < 9) {
          setTttCells((prev) => {
            if (prev[idx]) return prev;
            const copy = [...prev];
            copy[idx] = mark;
            return copy;
          });
          setTttTurn(mark === 'X' ? 'O' : 'X');
          setTttOpponent(fromUserId);
        }
      } else if (action === 'reset') {
        setTttCells(Array(9).fill(null));
        setTttTurn('X');
      }
    } else if (game === 'pingpong') {
      const s = ppStateRef.current;
      if (action === 'paddle') {
        const side = data.side === 'right' ? 'right' : 'left';
        const y = Number(data.y);
        if (Number.isFinite(y)) {
          if (side === 'left') s.ly = Math.max(0, Math.min(308, y));
          else s.ry = Math.max(0, Math.min(308, y));
          setPpOpponent(fromUserId);
        }
      } else if (action === 'ball' && ppRole === 'right') {
        if (Number.isFinite(Number(data.bx))) s.bx = Number(data.bx);
        if (Number.isFinite(Number(data.by))) s.by = Number(data.by);
        if (Number.isFinite(Number(data.vx))) s.vx = Number(data.vx);
        if (Number.isFinite(Number(data.vy))) s.vy = Number(data.vy);
        if (Number.isFinite(Number(data.ls))) s.leftScore = Number(data.ls);
        if (Number.isFinite(Number(data.rs))) s.rightScore = Number(data.rs);
        if (Number.isFinite(Number(data.rally))) s.rally = Number(data.rally);
        setPpScores({ left: s.leftScore, right: s.rightScore });
        setPpRally(s.rally);
        if (typeof data.winner === 'string' && data.winner) setPpWinner(data.winner);
        else if (data.winner === null) setPpWinner(null);
      } else if (action === 'reset') {
        s.bx = 320;
        s.by = 190;
        s.vx = 3.9;
        s.vy = 2.1;
        s.leftScore = 0;
        s.rightScore = 0;
        s.rally = 0;
        setPpScores({ left: 0, right: 0 });
        setPpRally(0);
        setPpWinner(null);
      }
    }
  }, [lastGameEvent, channelId, me.id, applyChessMove, resetChess, ppRole]);

  const legalForSelected = useMemo(() => {
    if (!selected) return [];
    return getLegalMoves(board, selected[0], selected[1]);
  }, [board, selected]);

  const chessStatus = useMemo(() => {
    const inCheck = isKingInCheck(board, turn);
    const anyMove = hasAnyLegalMove(board, turn);
    if (!anyMove && inCheck) return `${turn === 'w' ? 'Black' : 'White'} wins by Checkmate!`;
    if (!anyMove && !inCheck) return 'Stalemate — Draw!';
    if (botThinking) return 'Chess Bot is thinking...';
    if (inCheck) return `${turn === 'w' ? 'White' : 'Black'} is in check`;
    return `${turn === 'w' ? 'White' : 'Black'} to move`;
  }, [board, turn, botThinking]);

  const handleSquareClick = (r: number, c: number) => {
    if (botThinking) return;
    if (chessMode === 'bot' && turn !== 'w') return;
    if ((chessMode === 'w' || chessMode === 'b') && chessMode !== turn) return;
    const piece = board[r][c];
    if (selected) {
      const [sr, sc] = selected;
      if (sr === r && sc === c) {
        setSelected(null);
        return;
      }
      if (legalForSelected.some(([mr, mc]) => mr === r && mc === c)) {
        applyChessMove(sr, sc, r, c);
        if (chessMode === 'w' || chessMode === 'b') {
          onSendGameEvent('chess', 'move', { fr: sr, fc: sc, tr: r, tc: c });
        }
        return;
      }
    }
    if (piece && piece.color === turn) {
      setSelected([r, c]);
    } else {
      setSelected(null);
    }
  };

  // ---- PING PONG CANVAS LOOP ----
  useEffect(() => {
    if (tab !== 'pingpong') return;
    const canvas = ppCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 640;
    const H = 380;
    const PADDLE_H = 72;
    const PADDLE_W = 12;
    const keys = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'w' || e.key === 's') {
        keys.add(e.key);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const y = ((e.clientY - rect.top) / rect.height) * H - PADDLE_H / 2;
      const clamped = Math.max(0, Math.min(H - PADDLE_H, y));
      const s = ppStateRef.current;
      if (ppMode === 'bot' || ppRole === 'left') s.ly = clamped;
      else s.ry = clamped;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointermove', onPointerMove);

    let raf = 0;
    const step = (now: number) => {
      const s = ppStateRef.current;
      const moveSpeed = 6.2;
      if (keys.has('ArrowUp') || keys.has('w')) {
        if (ppMode === 'bot' || ppRole === 'left') s.ly = Math.max(0, s.ly - moveSpeed);
        else s.ry = Math.max(0, s.ry - moveSpeed);
      }
      if (keys.has('ArrowDown') || keys.has('s')) {
        if (ppMode === 'bot' || ppRole === 'left') s.ly = Math.min(H - PADDLE_H, s.ly + moveSpeed);
        else s.ry = Math.min(H - PADDLE_H, s.ry + moveSpeed);
      }

      const isAuthority = ppMode === 'bot' || ppRole === 'left';
      let currentWinner = ppWinner;
      if (isAuthority && now > s.pausedUntil && !currentWinner) {
        s.bx += s.vx;
        s.by += s.vy;

        if (s.by < 9 || s.by > H - 9) {
          s.vy = -s.vy;
          s.by = Math.max(9, Math.min(H - 9, s.by));
        }

        if (ppMode === 'bot') {
          const targetY = s.by - PADDLE_H / 2;
          const diff = targetY - s.ry;
          s.ry = Math.max(0, Math.min(H - PADDLE_H, s.ry + Math.sign(diff) * Math.min(Math.abs(diff), 3.65)));
        }

        if (s.bx <= 34 && s.bx >= 20 && s.by >= s.ly - 6 && s.by <= s.ly + PADDLE_H + 6 && s.vx < 0) {
          const hit = (s.by - (s.ly + PADDLE_H / 2)) / (PADDLE_H / 2);
          s.vx = Math.min(9.5, Math.abs(s.vx) * 1.06);
          s.vy = hit * 5.2;
          s.bx = 34;
          s.rally += 1;
          setPpRally(s.rally);
        }
        if (s.bx >= W - 34 && s.bx <= W - 20 && s.by >= s.ry - 6 && s.by <= s.ry + PADDLE_H + 6 && s.vx > 0) {
          const hit = (s.by - (s.ry + PADDLE_H / 2)) / (PADDLE_H / 2);
          s.vx = -Math.min(9.5, Math.abs(s.vx) * 1.06);
          s.vy = hit * 5.2;
          s.bx = W - 34;
          s.rally += 1;
          setPpRally(s.rally);
        }

        if (s.bx < 0) {
          s.rightScore += 1;
          s.rally = 0;
          setPpScores({ left: s.leftScore, right: s.rightScore });
          setPpRally(0);
          if (s.rightScore >= 11) {
            currentWinner = ppMode === 'bot' ? 'Coach Bot' : 'Right Player';
            setPpWinner(currentWinner);
          }
          s.bx = W / 2;
          s.by = H / 2;
          s.vx = 3.9;
          s.vy = (Math.random() - 0.5) * 3.8;
          s.pausedUntil = now + 700;
        } else if (s.bx > W) {
          s.leftScore += 1;
          s.rally = 0;
          setPpScores({ left: s.leftScore, right: s.rightScore });
          setPpRally(0);
          if (s.leftScore >= 11) {
            currentWinner = me.displayName;
            setPpWinner(currentWinner);
          }
          s.bx = W / 2;
          s.by = H / 2;
          s.vx = -3.9;
          s.vy = (Math.random() - 0.5) * 3.8;
          s.pausedUntil = now + 700;
        }
      }

      if (ppMode === 'multi' && now - s.lastSync > 55) {
        s.lastSync = now;
        onSendGameEvent('pingpong', 'paddle', { side: ppRole, y: ppRole === 'left' ? s.ly : s.ry });
        if (ppRole === 'left') {
          onSendGameEvent('pingpong', 'ball', {
            bx: s.bx,
            by: s.by,
            vx: s.vx,
            vy: s.vy,
            ls: s.leftScore,
            rs: s.rightScore,
            rally: s.rally,
            winner: currentWinner,
          });
        }
      }

      ctx.fillStyle = '#185f6e';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#eef4f7';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, W - 8, H - 8);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();

      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(W / 2, 0);
      ctx.lineTo(W / 2, H);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#e06358';
      ctx.beginPath();
      ctx.roundRect(22, s.ly, PADDLE_W, PADDLE_H, 5);
      ctx.fill();

      ctx.fillStyle = '#4c8bf5';
      ctx.beginPath();
      ctx.roundRect(W - 22 - PADDLE_W, s.ry, PADDLE_W, PADDLE_H, 5);
      ctx.fill();

      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(s.bx + 4, s.by + 6, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8d269';
      ctx.beginPath();
      ctx.arc(s.bx, s.by, 8, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointermove', onPointerMove);
    };
  }, [tab, ppMode, ppRole, ppWinner, me.displayName, onSendGameEvent]);

  const resetPingPong = () => {
    const s = ppStateRef.current;
    s.bx = 320;
    s.by = 190;
    s.vx = 3.9;
    s.vy = 2.1;
    s.leftScore = 0;
    s.rightScore = 0;
    s.rally = 0;
    setPpScores({ left: 0, right: 0 });
    setPpRally(0);
    setPpWinner(null);
    if (ppMode === 'multi') onSendGameEvent('pingpong', 'reset', {});
  };

  const tttResult = checkTttWinner(tttCells);
  const tttDraw = !tttResult.winner && tttCells.every(Boolean);

  const handleTttClick = (idx: number) => {
    if (tttCells[idx] || tttResult.winner) return;
    if (tttMode === 'bot' && tttTurn !== 'X') return;
    if ((tttMode === 'X' || tttMode === 'O') && tttMode !== tttTurn) return;
    const mark = tttTurn;
    setTttCells((prev) => {
      const next = [...prev];
      next[idx] = mark;
      return next;
    });
    setTttTurn(mark === 'X' ? 'O' : 'X');
    if (tttMode === 'X' || tttMode === 'O') {
      onSendGameEvent('tictactoe', 'move', { idx, mark });
    }
  };

  const chessOppUser = chessOpponent ? users.find((u) => u.id === chessOpponent) : null;
  const ppOppUser = ppOpponent ? users.find((u) => u.id === ppOpponent) : null;
  const tttOppUser = tttOpponent ? users.find((u) => u.id === tttOpponent) : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-[#191c22] border border-[#2d3442] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#14161a] border-b border-[#252a34] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            {([
              { id: 'chess', label: '♔ Chess' },
              { id: 'pingpong', label: '🏓 Table Tennis' },
              { id: 'tictactoe', label: '✕ Tic-Tac-Toe' },
            ] as { id: SalonGameTab; label: string }[]).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#5b7cfa] text-white'
                    : 'bg-[#232833] text-[#a6b0c3] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close games salon"
            className="p-1.5 rounded-lg text-[#98a2b3] hover:text-white hover:bg-[#252a34] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'chess' && (
            <div className="flex flex-col md:flex-row items-start justify-center gap-6">
              <div className="grid grid-cols-8 border-2 border-[#4d3d2f] rounded-lg overflow-hidden shadow-xl select-none shrink-0">
                {board.map((row, r) =>
                  row.map((piece, c) => {
                    const light = (r + c) % 2 === 0;
                    const isSel = selected?.[0] === r && selected?.[1] === c;
                    const isTarget = legalForSelected.some(([mr, mc]) => mr === r && mc === c);
                    const isLast =
                      (lastMove?.fr === r && lastMove?.fc === c) ||
                      (lastMove?.tr === r && lastMove?.tc === c);
                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onClick={() => handleSquareClick(r, c)}
                        className={`relative w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center text-2xl sm:text-3xl cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-[#e8b84b]/75'
                            : isLast
                              ? light
                                ? 'bg-[#d9d28a]'
                                : 'bg-[#8f8d4e]'
                              : light
                                ? 'bg-[#d9c7ab]'
                                : 'bg-[#7d6247]'
                        }`}
                      >
                        {isTarget && !piece && (
                          <span className="absolute w-3 h-3 rounded-full bg-black/30" />
                        )}
                        {isTarget && piece && (
                          <span className="absolute inset-0 ring-3 ring-inset ring-[#e8b84b]/90" />
                        )}
                        {piece && (
                          <span
                            className={`leading-none ${
                              piece.color === 'w'
                                ? 'text-[#fffaf0] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                                : 'text-[#1c1a18] drop-shadow-[0_1px_1px_rgba(255,255,255,0.28)]'
                            }`}
                          >
                            {PIECE_GLYPHS[piece.color][piece.type]}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="w-full md:w-64 space-y-4">
                <div className="p-3.5 rounded-xl bg-[#14161a] border border-[#2a313f] space-y-1.5">
                  <div className="text-[11px] font-medium text-[#8d96a8]">Match Status</div>
                  <div className="font-display text-sm font-semibold text-[#eef1f6]">{chessStatus}</div>
                  {chessMode === 'bot' ? (
                    <div className="text-[11px] text-[#e8b84b] flex items-center gap-1 pt-0.5">
                      <Bot className="w-3 h-3" /> Playing vs Chess Bot (Black)
                    </div>
                  ) : chessOppUser ? (
                    <div className="text-[11px] text-[#66e0ab] flex items-center gap-1 pt-0.5">
                      <Users className="w-3 h-3" /> Live with {chessOppUser.displayName}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-[#8d96a8]">Game Mode</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'bot', label: '🤖 Solo Bot' },
                      { id: 'local', label: 'Pass & Play' },
                      { id: 'w', label: '2P White' },
                      { id: 'b', label: '2P Black' },
                    ] as const).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setChessMode(m.id);
                          if (m.id === 'w' || m.id === 'b') {
                            onSendGameEvent('chess', 'claim', { color: m.id });
                          }
                        }}
                        className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                          chessMode === m.id
                            ? 'bg-[#5b7cfa] text-white'
                            : 'bg-[#252a34] text-[#b4bccb] hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 p-3 rounded-xl bg-[#14161a] border border-[#2a313f] text-xs">
                  <div>
                    <span className="text-[#8d96a8]">Captured White: </span>
                    <span className="text-base">{capturedW.join(' ') || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[#8d96a8]">Captured Black: </span>
                    <span className="text-base">{capturedB.join(' ') || '—'}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => resetChess(chessMode === 'w' || chessMode === 'b')}
                  className="w-full py-2 rounded-lg bg-[#252a34] hover:bg-[#303744] text-xs font-medium text-[#eef1f6] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Board
                </button>
                <p className="text-[11px] text-[#7f8899]">
                  To play live with a friend: one picks <strong>2P White</strong> and the other picks <strong>2P Black</strong>.
                </p>
              </div>
            </div>
          )}

          {tab === 'pingpong' && (
            <div className="flex flex-col items-center gap-4">
              <div className="w-full max-w-[640px] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-sm font-display font-semibold">
                  <span className="text-[#f0837a] tabular-nums">
                    {ppMode === 'bot' ? 'You' : 'Left'}: {ppScores.left}
                  </span>
                  <span className="text-[#6d7687]">—</span>
                  <span className="text-[#72a8ff] tabular-nums">
                    {ppMode === 'bot' ? 'Bot' : 'Right'}: {ppScores.right}
                  </span>
                  <span className="text-xs font-mono text-[#e8b84b] ml-2">
                    Rally {ppRally}
                  </span>
                  {ppMode === 'multi' && ppOppUser && (
                    <span className="text-[11px] text-[#66e0ab] flex items-center gap-1">
                      <Users className="w-3 h-3" /> {ppOppUser.displayName}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPpMode('bot');
                      resetPingPong();
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      ppMode === 'bot' ? 'bg-[#5b7cfa] text-white' : 'bg-[#252a34] text-[#b4bccb]'
                    }`}
                  >
                    Solo Bot
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPpMode('multi');
                      setPpRole('left');
                      resetPingPong();
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      ppMode === 'multi' && ppRole === 'left'
                        ? 'bg-[#e06358] text-white'
                        : 'bg-[#252a34] text-[#b4bccb]'
                    }`}
                  >
                    2P Left (Host)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPpMode('multi');
                      setPpRole('right');
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      ppMode === 'multi' && ppRole === 'right'
                        ? 'bg-[#4c8bf5] text-white'
                        : 'bg-[#252a34] text-[#b4bccb]'
                    }`}
                  >
                    2P Right
                  </button>
                  <button
                    type="button"
                    onClick={resetPingPong}
                    className="p-1.5 rounded-md bg-[#252a34] text-[#c2cad6] hover:text-white cursor-pointer"
                    title="Reset match"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative rounded-xl overflow-hidden border border-[#2d3442] shadow-2xl w-full max-w-[640px]">
                <canvas
                  ref={ppCanvasRef}
                  width={640}
                  height={380}
                  className="w-full h-auto block touch-none cursor-ns-resize"
                />
                {ppWinner && (
                  <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-3">
                    <Trophy className="w-9 h-9 text-[#e8b84b]" />
                    <div className="font-display text-xl font-bold text-white">{ppWinner} wins!</div>
                    <button
                      type="button"
                      onClick={resetPingPong}
                      className="px-4 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-sm font-medium text-white cursor-pointer"
                    >
                      Play Again
                    </button>
                  </div>
                )}
              </div>
              <p className="text-xs text-[#8d96a8]">
                Move mouse up/down on the table (or Arrow ↑/↓ or W/S). First to 11 wins! For 2P: one picks <strong>2P Left (Host)</strong>, friend picks <strong>2P Right</strong>.
              </p>
            </div>
          )}

          {tab === 'tictactoe' && (
            <div className="flex flex-col items-center gap-4 py-2">
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {([
                  { id: 'bot', label: '🤖 Solo Bot' },
                  { id: 'local', label: 'Pass & Play' },
                  { id: 'X', label: 'Live 2P (X)' },
                  { id: 'O', label: 'Live 2P (O)' },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTttMode(m.id)}
                    className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      tttMode === m.id ? 'bg-[#5b7cfa] text-white' : 'bg-[#252a34] text-[#b4bccb]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="font-display text-base font-semibold text-[#eef1f6] flex items-center gap-2">
                <span>
                  {tttResult.winner
                    ? `${tttResult.winner} wins this round!`
                    : tttDraw
                      ? "It's a tie!"
                      : `Turn: ${tttTurn}`}
                </span>
                {tttOppUser && (tttMode === 'X' || tttMode === 'O') && (
                  <span className="text-xs text-[#66e0ab] font-normal">· Live with {tttOppUser.displayName}</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {tttCells.map((val, idx) => {
                  const winCell = tttResult.line.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleTttClick(idx)}
                      className={`w-24 h-24 rounded-xl border text-4xl font-display font-bold flex items-center justify-center cursor-pointer transition-colors ${
                        winCell
                          ? 'bg-[#e8b84b]/25 border-[#e8b84b] text-[#f5d061]'
                          : 'bg-[#14161a] border-[#2d3442] hover:bg-[#232833]'
                      } ${val === 'X' ? 'text-[#5b7cfa]' : 'text-[#f07148]'}`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setTttCells(Array(9).fill(null));
                  setTttTurn('X');
                  if (tttMode === 'X' || tttMode === 'O') onSendGameEvent('tictactoe', 'reset', {});
                }}
                className="px-4 py-2 rounded-lg bg-[#252a34] hover:bg-[#303744] text-xs font-medium text-[#eef1f6] flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Game
              </button>
              <p className="text-xs text-[#7f8899]">
                For live 2P: one player selects <strong>Live 2P (X)</strong> and the other selects <strong>Live 2P (O)</strong>.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
