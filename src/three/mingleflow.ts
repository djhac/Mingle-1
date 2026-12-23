// MingleFlow (.mflow) — Ultra-simple, safe, TypeScript-inspired 3D scripting language.
// Includes: Lexer, Recursive-Descent Parser, Type-Checker/Semantic Validator,
// JSON-serializable AST, Allow-Listed Sandbox Interpreter (NO eval, NO new Function),
// and shared AI Co-Pilot system prompt.

export type MflowPrimitiveType = 'bool' | 'number' | 'string' | 'color';

export interface MflowDiagnostic {
  level: 'error' | 'warning';
  line: number;
  column: number;
  message: string;
}

export interface MflowLocation {
  line: number;
  column: number;
}

export type MflowValue = boolean | number | string;

export interface MflowLiteralExpr {
  kind: 'literal';
  value: MflowValue;
  valueType: MflowPrimitiveType;
  loc: MflowLocation;
}

export interface MflowIdentExpr {
  kind: 'ident';
  name: string;
  loc: MflowLocation;
}

export interface MflowUnaryExpr {
  kind: 'unary';
  op: '!' | '-';
  operand: MflowExpr;
  loc: MflowLocation;
}

export interface MflowBinaryExpr {
  kind: 'binary';
  op: '==' | '!=' | '<' | '>' | '<=' | '>=' | '&&' | '||' | '+' | '-';
  left: MflowExpr;
  right: MflowExpr;
  loc: MflowLocation;
}

export type MflowExpr = MflowLiteralExpr | MflowIdentExpr | MflowUnaryExpr | MflowBinaryExpr;

export type MflowStmt =
  | { kind: 'toggle'; property: 'glow' | 'light' | 'visible' | 'state'; target: string | null; loc: MflowLocation }
  | { kind: 'setProp'; property: 'glow' | 'light' | 'visible'; target: string | null; on: boolean; loc: MflowLocation }
  | { kind: 'door'; action: 'open' | 'close'; target: string | null; loc: MflowLocation }
  | { kind: 'spin'; target: string | null; radians: number; loc: MflowLocation }
  | { kind: 'move'; target: string | null; mode: 'by' | 'to'; x: number; y: number; z: number; loc: MflowLocation }
  | { kind: 'scale'; target: string | null; x: number; y: number; z: number; loc: MflowLocation }
  | { kind: 'color'; target: string | null; hex: string; loc: MflowLocation }
  | { kind: 'teleport'; district: string | null; x: number | null; z: number | null; loc: MflowLocation }
  | { kind: 'openCinema'; loc: MflowLocation }
  | { kind: 'sound'; name: string; loc: MflowLocation }
  | { kind: 'say'; text: string; loc: MflowLocation }
  | { kind: 'log'; expr: MflowExpr; loc: MflowLocation }
  | { kind: 'assign'; name: string; expr: MflowExpr; loc: MflowLocation }
  | { kind: 'if'; condition: MflowExpr; thenBody: MflowStmt[]; elseBody: MflowStmt[]; loc: MflowLocation };

export interface MflowStateDecl {
  kind: 'state';
  name: string;
  declaredType: MflowPrimitiveType | null;
  inferredType: MflowPrimitiveType;
  initialValue: MflowValue;
  loc: MflowLocation;
}

export type MflowEventTrigger =
  | { kind: 'click'; target: string | null }
  | { kind: 'near'; target: string | null; radiusMeters: number }
  | { kind: 'tick' }
  | { kind: 'every'; intervalSec: number };

export interface MflowEventHandler {
  kind: 'event';
  trigger: MflowEventTrigger;
  body: MflowStmt[];
  loc: MflowLocation;
}

export interface MflowProgram {
  version: 1;
  language: 'mflow';
  states: MflowStateDecl[];
  handlers: MflowEventHandler[];
}

export interface MflowCompileResult {
  program: MflowProgram | null;
  diagnostics: MflowDiagnostic[];
  ok: boolean;
}

export interface MflowRoomObjectRef {
  id: string;
  name: string;
  prefab: string;
  alias?: string;
}

export const MFLOW_ALLOWED_SOUNDS = new Set([
  'click',
  'chime',
  'door',
  'whoosh',
  'pop',
  'bell',
  'sparkle',
  'error',
]);

export const MFLOW_ALLOWED_DISTRICTS = new Set([
  'plaza',
  'cinema',
  'fair',
  'boardwalk',
  'hillside',
]);

export const DEFAULT_MFLOW_SCRIPT = `// MingleFlow (.mflow) — Safe 3D Event Script
state glowOn: bool = true;

on click {
  toggle glow;
  sound "click";
  say "Light toggled!";
}

// Examples:
// on click @portal_cinema { teleport "cinema"; say "Welcome to Cinema"; }
// on near @djhac 4m { open door @gate_01; }
// every 2s { spin @wheel by 15deg; }
// state nightMode: bool = false;
// if nightMode { light @street on; }
`;

export function toMflowSlug(name: string): string {
  const s = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return s || 'obj';
}

export const MFLOW_SYSTEM_PROMPT = `You are the MingleFlow (.mflow) Co-Pilot for Mingle 3D World Studio.
The owner (djhac) may write instructions in **English or Persian (فارسی)**.
Return ONLY valid MingleFlow (.mflow) code — NO JavaScript, NO TypeScript functions, NO markdown fences.

Exact MingleFlow Grammar:
1) State declarations:
   state <name>: bool|number|string|color = <literal>;
   (Type annotation is optional. Example: state nightMode: bool = false;)

2) Event handlers:
   on click @object_id { <statements> }
   on click { <statements> }
   on near @object_id 4m { <statements> }
   on near @djhac 4m { <statements> }
   on tick { <statements> }
   every 2s { <statements> }
   every 500ms { <statements> }

3) Allowed statements (end each with ;):
   toggle glow; | toggle glow @id; | toggle light @id; | toggle visible @id; | toggle <stateVar>;
   glow [@id] on|off; | light [@id] on|off; | visible [@id] on|off;
   open door [@id]; | close door [@id]; | open [@id]; | close [@id];
   spin [@id] by 15deg; | spin [@id] by 0.5rad;
   move [@id] by (0, 0.5, 0); | move [@id] to (0, 2, 0);
   scale [@id] 1.5; | scale [@id] to (1.2, 1.2, 1.2);
   color [@id] "#ff8844";
   teleport "cinema";  (valid districts: "plaza", "cinema", "fair", "boardwalk", "hillside")
   teleport (10, -5);
   open cinema;
   sound "click";  (valid sounds: "click", "chime", "door", "whoosh", "pop", "bell", "sparkle")
   say "Welcome to Cinema";
   log <expr>;
   set <stateVar> = <expr>;
   if <cond> { <statements> } else { <statements> }

Rules:
- Only reference object IDs/aliases that exist in the provided room object list (or @djhac / @player for proximity).
- Keep code clean, readable, and concise.
- Use English or Persian text inside say "..." matching the user's language.
- Provide a short summary describing what the script does.`;

// ==========================================
// 1. Lexer
// ==========================================

type TokenType =
  | 'ident'
  | 'ref'
  | 'string'
  | 'number'
  | 'color'
  | 'punct'
  | 'op'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
  unit?: string;
  line: number;
  column: number;
}

function tokenizeMflow(source: string): { tokens: Token[]; diagnostics: MflowDiagnostic[] } {
  const tokens: Token[] = [];
  const diagnostics: MflowDiagnostic[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const n = source.length;

  const advance = (count = 1) => {
    for (let k = 0; k < count; k++) {
      if (source[i] === '\n') {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < n) {
    const ch = source[i];
    if (/\s/.test(ch)) {
      advance();
      continue;
    }
    // Line comment //
    if (ch === '/' && source[i + 1] === '/') {
      while (i < n && source[i] !== '\n') advance();
      continue;
    }
    // Block comment /* ... */
    if (ch === '/' && source[i + 1] === '*') {
      const startLine = line;
      const startCol = col;
      advance(2);
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) advance();
      if (i >= n) {
        diagnostics.push({ level: 'error', line: startLine, column: startCol, message: 'Unterminated block comment.' });
        break;
      }
      advance(2);
      continue;
    }
    // Object reference @lamp_01
    if (ch === '@') {
      const startLine = line;
      const startCol = col;
      advance();
      let name = '';
      while (i < n && /[A-Za-z0-9_-]/.test(source[i])) {
        name += source[i];
        advance();
      }
      if (!name) {
        diagnostics.push({ level: 'error', line: startLine, column: startCol, message: 'Expected object ID after "@".' });
      } else {
        tokens.push({ type: 'ref', value: name, line: startLine, column: startCol });
      }
      continue;
    }
    // Hex color literal #ff8844
    if (ch === '#') {
      const startLine = line;
      const startCol = col;
      let hex = '#';
      advance();
      while (i < n && /[0-9a-fA-F]/.test(source[i])) {
        hex += source[i];
        advance();
      }
      if (hex.length !== 7 && hex.length !== 4) {
        diagnostics.push({ level: 'error', line: startLine, column: startCol, message: `Invalid hex color "${hex}". Use #RRGGBB.` });
      } else {
        const normalized =
          hex.length === 4
            ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`.toLowerCase()
            : hex.toLowerCase();
        tokens.push({ type: 'color', value: normalized, line: startLine, column: startCol });
      }
      continue;
    }
    // String literal "..." or '...'
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const startLine = line;
      const startCol = col;
      advance();
      let str = '';
      let closed = false;
      while (i < n) {
        if (source[i] === '\\' && i + 1 < n) {
          const next = source[i + 1];
          str += next === 'n' ? '\n' : next === 't' ? '\t' : next;
          advance(2);
          continue;
        }
        if (source[i] === quote) {
          advance();
          closed = true;
          break;
        }
        str += source[i];
        advance();
      }
      if (!closed) {
        diagnostics.push({ level: 'error', line: startLine, column: startCol, message: 'Unterminated string literal.' });
      } else {
        tokens.push({ type: 'string', value: str, line: startLine, column: startCol });
      }
      continue;
    }
    // Number with optional unit (deg, rad, ms, cm, s, m)
    if (/[0-9]/.test(ch)) {
      const startLine = line;
      const startCol = col;
      let num = '';
      while (i < n && /[0-9.]/.test(source[i])) {
        num += source[i];
        advance();
      }
      let unit = '';
      if (i < n && /[a-zA-Z]/.test(source[i])) {
        const peekStart = i;
        let u = '';
        while (i < n && /[a-zA-Z]/.test(source[i])) {
          u += source[i];
          advance();
        }
        const lowerU = u.toLowerCase();
        if (['deg', 'rad', 'ms', 's', 'm', 'cm'].includes(lowerU)) {
          unit = lowerU;
        } else {
          // Revert so unknown identifier gets caught cleanly by parser
          i = peekStart;
          col = startCol + num.length;
        }
      }
      tokens.push({ type: 'number', value: num, unit: unit || undefined, line: startLine, column: startCol });
      continue;
    }
    // Multi-char operators
    const two = source.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) {
      tokens.push({ type: 'op', value: two, line, column: col });
      advance(2);
      continue;
    }
    if (['!', '=', '<', '>', '+', '-'].includes(ch)) {
      tokens.push({ type: 'op', value: ch, line, column: col });
      advance();
      continue;
    }
    if (['{', '}', '(', ')', ';', ':', ','].includes(ch)) {
      tokens.push({ type: 'punct', value: ch, line, column: col });
      advance();
      continue;
    }
    // Identifiers / keywords
    if (/[A-Za-z_]/.test(ch)) {
      const startLine = line;
      const startCol = col;
      let id = '';
      while (i < n && /[A-Za-z0-9_]/.test(source[i])) {
        id += source[i];
        advance();
      }
      tokens.push({ type: 'ident', value: id, line: startLine, column: startCol });
      continue;
    }
    diagnostics.push({ level: 'error', line, column: col, message: `Unexpected character "${ch}".` });
    advance();
  }

  tokens.push({ type: 'eof', value: '', line, column: col });
  return { tokens, diagnostics };
}

// ==========================================
// 2. Recursive-Descent Parser
// ==========================================

class MflowParser {
  private readonly tokens: Token[];
  private pos = 0;
  public diagnostics: MflowDiagnostic[] = [];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): Token {
    return this.tokens[this.pos + offset] ?? this.tokens[this.tokens.length - 1];
  }

  private next(): Token {
    const t = this.peek();
    if (t.type !== 'eof') this.pos++;
    return t;
  }

  private isWord(word: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t.type === 'ident' && t.value.toLowerCase() === word;
  }

  private isPunct(p: string): boolean {
    const t = this.peek();
    return t.type === 'punct' && t.value === p;
  }

  private matchPunct(p: string): boolean {
    if (this.isPunct(p)) {
      this.next();
      return true;
    }
    return false;
  }

  private matchWord(w: string): boolean {
    if (this.isWord(w)) {
      this.next();
      return true;
    }
    return false;
  }

  private consumeSemi(): void {
    this.matchPunct(';');
  }

  private err(t: Token, message: string): void {
    this.diagnostics.push({ level: 'error', line: t.line, column: t.column, message });
  }

  private syncToStmtEnd(): void {
    while (this.peek().type !== 'eof') {
      const t = this.next();
      if (t.type === 'punct' && (t.value === ';' || t.value === '}')) return;
    }
  }

  public parseProgram(): MflowProgram {
    const states: MflowStateDecl[] = [];
    const handlers: MflowEventHandler[] = [];

    while (this.peek().type !== 'eof') {
      const t = this.peek();
      if (this.isWord('state')) {
        const s = this.parseStateDecl();
        if (s) states.push(s);
      } else if (this.isWord('on') || this.isWord('every')) {
        const h = this.parseEventHandler();
        if (h) handlers.push(h);
      } else {
        this.err(
          t,
          `Expected "state", "on click/near/tick", or "every <time>" at top level, got "${t.value || t.type}".`
        );
        this.syncToStmtEnd();
      }
    }

    return { version: 1, language: 'mflow', states, handlers };
  }

  private parseStateDecl(): MflowStateDecl | null {
    const kw = this.next(); // state
    const nameTok = this.next();
    if (nameTok.type !== 'ident') {
      this.err(nameTok, 'Expected state variable name.');
      this.syncToStmtEnd();
      return null;
    }
    let declaredType: MflowPrimitiveType | null = null;
    if (this.matchPunct(':')) {
      const typeTok = this.next();
      const lt = typeTok.value.toLowerCase();
      if (lt === 'bool' || lt === 'boolean') declaredType = 'bool';
      else if (lt === 'number' || lt === 'num' || lt === 'int' || lt === 'float') declaredType = 'number';
      else if (lt === 'string' || lt === 'str' || lt === 'text') declaredType = 'string';
      else if (lt === 'color' || lt === 'hex') declaredType = 'color';
      else {
        this.err(typeTok, `Unknown type "${typeTok.value}". Use bool, number, string, or color.`);
      }
    }
    if (!(this.peek().type === 'op' && this.peek().value === '=')) {
      this.err(this.peek(), `Expected "=" in state declaration for "${nameTok.value}".`);
      this.syncToStmtEnd();
      return null;
    }
    this.next(); // =
    const lit = this.parseLiteralValue();
    if (!lit) {
      this.syncToStmtEnd();
      return null;
    }
    this.consumeSemi();
    return {
      kind: 'state',
      name: nameTok.value,
      declaredType,
      inferredType: lit.valueType,
      initialValue: lit.value,
      loc: { line: kw.line, column: kw.column },
    };
  }

  private parseLiteralValue(): { value: MflowValue; valueType: MflowPrimitiveType; loc: MflowLocation } | null {
    const t = this.peek();
    if (t.type === 'op' && t.value === '-' && this.peek(1).type === 'number') {
      this.next();
      const num = this.next();
      return { value: -Number(num.value), valueType: 'number', loc: { line: t.line, column: t.column } };
    }
    if (t.type === 'number') {
      this.next();
      return { value: Number(t.value), valueType: 'number', loc: { line: t.line, column: t.column } };
    }
    if (t.type === 'string') {
      this.next();
      const isHex = /^#[0-9a-fA-F]{6}$/.test(t.value);
      return { value: t.value, valueType: isHex ? 'color' : 'string', loc: { line: t.line, column: t.column } };
    }
    if (t.type === 'color') {
      this.next();
      return { value: t.value, valueType: 'color', loc: { line: t.line, column: t.column } };
    }
    if (this.isWord('true') || this.isWord('on')) {
      this.next();
      return { value: true, valueType: 'bool', loc: { line: t.line, column: t.column } };
    }
    if (this.isWord('false') || this.isWord('off')) {
      this.next();
      return { value: false, valueType: 'bool', loc: { line: t.line, column: t.column } };
    }
    this.err(t, `Expected literal value (bool, number, string, or #color), got "${t.value || t.type}".`);
    return null;
  }

  private parseEventHandler(): MflowEventHandler | null {
    const start = this.next(); // on | every
    let trigger: MflowEventTrigger;

    if (start.value.toLowerCase() === 'every') {
      const dur = this.next();
      if (dur.type !== 'number') {
        this.err(dur, 'Expected duration after "every" (e.g. "every 2s" or "every 500ms").');
        this.syncToStmtEnd();
        return null;
      }
      const raw = Number(dur.value);
      const sec = dur.unit === 'ms' ? raw / 1000 : raw;
      trigger = { kind: 'every', intervalSec: sec };
    } else {
      const ev = this.next();
      const evName = ev.value.toLowerCase();
      if (evName === 'click') {
        const target = this.peek().type === 'ref' ? this.next().value : null;
        trigger = { kind: 'click', target };
      } else if (evName === 'near') {
        const target = this.peek().type === 'ref' ? this.next().value : null;
        let radiusMeters = 4;
        if (this.peek().type === 'number') {
          const distTok = this.next();
          const d = Number(distTok.value);
          radiusMeters = distTok.unit === 'cm' ? d / 100 : d;
        }
        trigger = { kind: 'near', target, radiusMeters };
      } else if (evName === 'tick') {
        trigger = { kind: 'tick' };
      } else {
        this.err(ev, `Unknown event "${ev.value}". Use "click", "near", or "tick".`);
        this.syncToStmtEnd();
        return null;
      }
    }

    const body = this.parseBlock();
    return {
      kind: 'event',
      trigger,
      body,
      loc: { line: start.line, column: start.column },
    };
  }

  private parseBlock(): MflowStmt[] {
    if (!this.matchPunct('{')) {
      this.err(this.peek(), 'Expected "{" to open block.');
      return [];
    }
    const stmts: MflowStmt[] = [];
    while (!this.isPunct('}') && this.peek().type !== 'eof') {
      const st = this.parseStmt();
      if (st) stmts.push(st);
    }
    if (!this.matchPunct('}')) {
      this.err(this.peek(), 'Expected "}" to close block.');
    }
    return stmts;
  }

  private parseOptionalRef(): string | null {
    return this.peek().type === 'ref' ? this.next().value : null;
  }

  private parseSignedNumber(): number | null {
    let sign = 1;
    if (this.peek().type === 'op' && this.peek().value === '-') {
      sign = -1;
      this.next();
    } else if (this.peek().type === 'op' && this.peek().value === '+') {
      this.next();
    }
    if (this.peek().type !== 'number') {
      this.err(this.peek(), `Expected number, got "${this.peek().value || this.peek().type}".`);
      return null;
    }
    const t = this.next();
    return sign * Number(t.value);
  }

  private parseVec3(): [number, number, number] | null {
    const hasParen = this.matchPunct('(');
    const x = this.parseSignedNumber();
    if (x === null) return null;
    this.matchPunct(',');
    const y = this.parseSignedNumber();
    if (y === null) return null;
    this.matchPunct(',');
    const z = this.parseSignedNumber();
    if (z === null) return null;
    if (hasParen) this.matchPunct(')');
    return [x, y, z];
  }

  private parseStmt(): MflowStmt | null {
    const t = this.peek();
    const loc = { line: t.line, column: t.column };

    if (t.type !== 'ident') {
      this.err(t, `Unexpected token "${t.value || t.type}" in statement.`);
      this.syncToStmtEnd();
      return null;
    }

    const w = t.value.toLowerCase();

    // if <cond> { ... } [else { ... }]
    if (w === 'if') {
      this.next();
      const condition = this.parseExpr();
      const thenBody = this.parseBlock();
      const elseBody = this.matchWord('else') ? this.parseBlock() : [];
      return { kind: 'if', condition, thenBody, elseBody, loc };
    }

    // toggle glow|light|visible [@target] | toggle <stateName>
    if (w === 'toggle') {
      this.next();
      if (this.isWord('glow')) {
        this.next();
        const target = this.parseOptionalRef();
        this.consumeSemi();
        return { kind: 'toggle', property: 'glow', target, loc };
      }
      if (this.isWord('light')) {
        this.next();
        const target = this.parseOptionalRef();
        this.consumeSemi();
        return { kind: 'toggle', property: 'light', target, loc };
      }
      if (this.isWord('visible')) {
        this.next();
        const target = this.parseOptionalRef();
        this.consumeSemi();
        return { kind: 'toggle', property: 'visible', target, loc };
      }
      const nextTok = this.next();
      if (nextTok.type !== 'ident') {
        this.err(nextTok, 'Expected "glow", "light", "visible", or state variable name after "toggle".');
        this.syncToStmtEnd();
        return null;
      }
      this.consumeSemi();
      return { kind: 'toggle', property: 'state', target: nextTok.value, loc };
    }

    // glow|light|visible [@target] on|off
    if (w === 'glow' || w === 'light' || w === 'visible') {
      const prop = w as 'glow' | 'light' | 'visible';
      this.next();
      const target = this.parseOptionalRef();
      let on = true;
      if (this.matchWord('on') || this.matchWord('true')) on = true;
      else if (this.matchWord('off') || this.matchWord('false')) on = false;
      else {
        this.err(this.peek(), `Expected "on" or "off" after "${prop}".`);
        this.syncToStmtEnd();
        return null;
      }
      this.consumeSemi();
      return { kind: 'setProp', property: prop, target, on, loc };
    }

    // open cinema | open [door] [@target] | close [door] [@target]
    if (w === 'open' || w === 'close') {
      this.next();
      if (w === 'open' && this.matchWord('cinema')) {
        this.consumeSemi();
        return { kind: 'openCinema', loc };
      }
      this.matchWord('door');
      const target = this.parseOptionalRef();
      this.consumeSemi();
      return { kind: 'door', action: w as 'open' | 'close', target, loc };
    }

    // spin [@target] [by] <angle>(deg|rad)
    if (w === 'spin') {
      this.next();
      const target = this.parseOptionalRef();
      this.matchWord('by');
      let sign = 1;
      if (this.peek().type === 'op' && this.peek().value === '-') {
        sign = -1;
        this.next();
      }
      const amt = this.next();
      if (amt.type !== 'number') {
        this.err(amt, 'Expected angle after "spin" (e.g. "spin @wheel by 15deg").');
        this.syncToStmtEnd();
        return null;
      }
      const raw = sign * Number(amt.value);
      const radians = amt.unit === 'rad' ? raw : (raw * Math.PI) / 180;
      this.consumeSemi();
      return { kind: 'spin', target, radians, loc };
    }

    // move [@target] [by|to] (x, y, z)
    if (w === 'move') {
      this.next();
      const target = this.parseOptionalRef();
      const mode: 'by' | 'to' = this.matchWord('to') ? 'to' : (this.matchWord('by'), 'by');
      const v = this.parseVec3();
      if (!v) {
        this.syncToStmtEnd();
        return null;
      }
      this.consumeSemi();
      return { kind: 'move', target, mode, x: v[0], y: v[1], z: v[2], loc };
    }

    // scale [@target] [to] n | (x, y, z)
    if (w === 'scale') {
      this.next();
      const target = this.parseOptionalRef();
      this.matchWord('to');
      if (this.isPunct('(')) {
        const v = this.parseVec3();
        if (!v) {
          this.syncToStmtEnd();
          return null;
        }
        this.consumeSemi();
        return { kind: 'scale', target, x: v[0], y: v[1], z: v[2], loc };
      }
      const s = this.parseSignedNumber();
      if (s === null) {
        this.syncToStmtEnd();
        return null;
      }
      this.consumeSemi();
      return { kind: 'scale', target, x: s, y: s, z: s, loc };
    }

    // color [@target] #hex | "#hex"
    if (w === 'color') {
      this.next();
      const target = this.parseOptionalRef();
      const colTok = this.next();
      if (
        (colTok.type === 'color') ||
        (colTok.type === 'string' && /^#[0-9a-fA-F]{6}$/.test(colTok.value))
      ) {
        this.consumeSemi();
        return { kind: 'color', target, hex: colTok.value.toLowerCase(), loc };
      }
      this.err(colTok, `Expected hex color like "#ff8844", got "${colTok.value}".`);
      this.syncToStmtEnd();
      return null;
    }

    // teleport "cinema" | teleport (x, z)
    if (w === 'teleport') {
      this.next();
      if (this.peek().type === 'string') {
        const distTok = this.next();
        this.consumeSemi();
        return { kind: 'teleport', district: distTok.value.trim().toLowerCase(), x: null, z: null, loc };
      }
      const hasParen = this.matchPunct('(');
      const x = this.parseSignedNumber();
      if (x === null) {
        this.syncToStmtEnd();
        return null;
      }
      this.matchPunct(',');
      const z = this.parseSignedNumber();
      if (z === null) {
        this.syncToStmtEnd();
        return null;
      }
      if (hasParen) this.matchPunct(')');
      this.consumeSemi();
      return { kind: 'teleport', district: null, x, z, loc };
    }

    // sound "click"
    if (w === 'sound') {
      this.next();
      const s = this.next();
      if (s.type !== 'string') {
        this.err(s, 'Expected sound name string (e.g. sound "click";).');
        this.syncToStmtEnd();
        return null;
      }
      this.consumeSemi();
      return { kind: 'sound', name: s.value.trim().toLowerCase(), loc };
    }

    // say "Welcome" | toast "Welcome"
    if (w === 'say' || w === 'toast') {
      this.next();
      const s = this.next();
      if (s.type !== 'string') {
        this.err(s, `Expected quoted message after "${w}".`);
        this.syncToStmtEnd();
        return null;
      }
      this.consumeSemi();
      return { kind: 'say', text: s.value, loc };
    }

    // log <expr>
    if (w === 'log') {
      this.next();
      const expr = this.parseExpr();
      this.consumeSemi();
      return { kind: 'log', expr, loc };
    }

    // set x = <expr>
    if (w === 'set') {
      this.next();
      const nameTok = this.next();
      if (nameTok.type !== 'ident') {
        this.err(nameTok, 'Expected state variable name after "set".');
        this.syncToStmtEnd();
        return null;
      }
      if (!(this.peek().type === 'op' && this.peek().value === '=')) {
        this.err(this.peek(), `Expected "=" after "set ${nameTok.value}".`);
        this.syncToStmtEnd();
        return null;
      }
      this.next();
      const expr = this.parseExpr();
      this.consumeSemi();
      return { kind: 'assign', name: nameTok.value, expr, loc };
    }

    // Shorthand assignment: nightMode = true;
    if (this.peek(1).type === 'op' && this.peek(1).value === '=') {
      const nameTok = this.next();
      this.next(); // =
      const expr = this.parseExpr();
      this.consumeSemi();
      return { kind: 'assign', name: nameTok.value, expr, loc };
    }

    this.err(t, `Unknown action "${t.value}". Try: toggle, light, glow, open, close, spin, move, scale, color, teleport, sound, say, log, set, or if.`);
    this.syncToStmtEnd();
    return null;
  }

  private parseExpr(): MflowExpr {
    return this.parseOr();
  }

  private parseOr(): MflowExpr {
    let left = this.parseAnd();
    while (this.peek().type === 'op' && this.peek().value === '||') {
      const opTok = this.next();
      left = { kind: 'binary', op: '||', left, right: this.parseAnd(), loc: { line: opTok.line, column: opTok.column } };
    }
    return left;
  }

  private parseAnd(): MflowExpr {
    let left = this.parseCompare();
    while (this.peek().type === 'op' && this.peek().value === '&&') {
      const opTok = this.next();
      left = { kind: 'binary', op: '&&', left, right: this.parseCompare(), loc: { line: opTok.line, column: opTok.column } };
    }
    return left;
  }

  private parseCompare(): MflowExpr {
    let left = this.parseAdd();
    while (this.peek().type === 'op' && ['==', '!=', '<', '>', '<=', '>='].includes(this.peek().value)) {
      const opTok = this.next();
      left = {
        kind: 'binary',
        op: opTok.value as '==' | '!=' | '<' | '>' | '<=' | '>=',
        left,
        right: this.parseAdd(),
        loc: { line: opTok.line, column: opTok.column },
      };
    }
    return left;
  }

  private parseAdd(): MflowExpr {
    let left = this.parseUnary();
    while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const opTok = this.next();
      left = {
        kind: 'binary',
        op: opTok.value as '+' | '-',
        left,
        right: this.parseUnary(),
        loc: { line: opTok.line, column: opTok.column },
      };
    }
    return left;
  }

  private parseUnary(): MflowExpr {
    const t = this.peek();
    if (t.type === 'op' && (t.value === '!' || t.value === '-')) {
      this.next();
      return { kind: 'unary', op: t.value as '!' | '-', operand: this.parseUnary(), loc: { line: t.line, column: t.column } };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): MflowExpr {
    const t = this.peek();
    if (this.matchPunct('(')) {
      const expr = this.parseExpr();
      this.matchPunct(')');
      return expr;
    }
    if (t.type === 'number') {
      this.next();
      return { kind: 'literal', value: Number(t.value), valueType: 'number', loc: { line: t.line, column: t.column } };
    }
    if (t.type === 'string') {
      this.next();
      const isHex = /^#[0-9a-fA-F]{6}$/.test(t.value);
      return { kind: 'literal', value: t.value, valueType: isHex ? 'color' : 'string', loc: { line: t.line, column: t.column } };
    }
    if (t.type === 'color') {
      this.next();
      return { kind: 'literal', value: t.value, valueType: 'color', loc: { line: t.line, column: t.column } };
    }
    if (this.isWord('true') || this.isWord('on')) {
      this.next();
      return { kind: 'literal', value: true, valueType: 'bool', loc: { line: t.line, column: t.column } };
    }
    if (this.isWord('false') || this.isWord('off')) {
      this.next();
      return { kind: 'literal', value: false, valueType: 'bool', loc: { line: t.line, column: t.column } };
    }
    if (t.type === 'ident') {
      this.next();
      return { kind: 'ident', name: t.value, loc: { line: t.line, column: t.column } };
    }
    this.err(t, `Expected expression, got "${t.value || t.type}".`);
    return { kind: 'literal', value: false, valueType: 'bool', loc: { line: t.line, column: t.column } };
  }
}

// ==========================================
// 3. Type-Checker & Semantic Validator
// ==========================================

function isSpecialPlayerRef(ref: string): boolean {
  const low = ref.toLowerCase();
  return low === 'djhac' || low === 'player' || low === 'self' || low === 'me';
}

function compactRefKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function resolveMflowObjectRef(
  ref: string | null,
  objects: MflowRoomObjectRef[],
  boundObjectId?: string | null
): MflowRoomObjectRef | null {
  if (!ref || ref.toLowerCase() === 'self') {
    if (boundObjectId) {
      return objects.find((o) => o.id === boundObjectId) ?? null;
    }
    return null;
  }
  const low = ref.toLowerCase();
  const compact = compactRefKey(ref);
  return (
    objects.find((o) => o.id.toLowerCase() === low) ??
    objects.find((o) => (o.alias || toMflowSlug(o.name)).toLowerCase() === low) ??
    objects.find((o) => o.name.toLowerCase() === low) ??
    objects.find((o) => compactRefKey(o.name) === compact) ??
    objects.find((o) => compactRefKey(o.alias || toMflowSlug(o.name)) === compact) ??
    objects.find((o) => o.prefab.toLowerCase() === low) ??
    null
  );
}

function checkMflowProgram(
  program: MflowProgram,
  roomObjects: MflowRoomObjectRef[],
  strictRefs: boolean
): MflowDiagnostic[] {
  const diagnostics: MflowDiagnostic[] = [];
  const stateTypes = new Map<string, MflowPrimitiveType>();

  for (const s of program.states) {
    if (stateTypes.has(s.name)) {
      diagnostics.push({
        level: 'error',
        line: s.loc.line,
        column: s.loc.column,
        message: `Duplicate state variable "${s.name}".`,
      });
    }
    if (s.declaredType && s.declaredType !== s.inferredType) {
      // Allow string literal matching hex color to satisfy color
      if (!(s.declaredType === 'color' && s.inferredType === 'string' && /^#[0-9a-fA-F]{6}$/.test(String(s.initialValue)))) {
        diagnostics.push({
          level: 'error',
          line: s.loc.line,
          column: s.loc.column,
          message: `Type mismatch for "${s.name}": expected ${s.declaredType}, got ${s.inferredType}.`,
        });
      }
    }
    stateTypes.set(s.name, s.declaredType ?? s.inferredType);
  }

  const inferExprType = (expr: MflowExpr): MflowPrimitiveType | 'unknown' => {
    switch (expr.kind) {
      case 'literal':
        return expr.valueType;
      case 'ident': {
        const t = stateTypes.get(expr.name);
        if (!t) {
          diagnostics.push({
            level: 'error',
            line: expr.loc.line,
            column: expr.loc.column,
            message: `Unknown state variable "${expr.name}". Declare it with "state ${expr.name}: bool = false;".`,
          });
          return 'unknown';
        }
        return t;
      }
      case 'unary': {
        const inner = inferExprType(expr.operand);
        if (expr.op === '!' && inner !== 'unknown' && inner !== 'bool') {
          diagnostics.push({
            level: 'error',
            line: expr.loc.line,
            column: expr.loc.column,
            message: `Cannot apply "!" to ${inner}; expected bool.`,
          });
        }
        if (expr.op === '-' && inner !== 'unknown' && inner !== 'number') {
          diagnostics.push({
            level: 'error',
            line: expr.loc.line,
            column: expr.loc.column,
            message: `Cannot negate ${inner}; expected number.`,
          });
        }
        return expr.op === '!' ? 'bool' : 'number';
      }
      case 'binary': {
        const lt = inferExprType(expr.left);
        const rt = inferExprType(expr.right);
        if (['==', '!=', '<', '>', '<=', '>='].includes(expr.op)) {
          if (lt !== 'unknown' && rt !== 'unknown' && lt !== rt) {
            diagnostics.push({
              level: 'error',
              line: expr.loc.line,
              column: expr.loc.column,
              message: `Cannot compare ${lt} with ${rt} using "${expr.op}".`,
            });
          }
          return 'bool';
        }
        if (expr.op === '&&' || expr.op === '||') return 'bool';
        if (expr.op === '+' && (lt === 'string' || rt === 'string')) return 'string';
        return 'number';
      }
    }
  };

  const validateRef = (ref: string | null, loc: MflowLocation, allowPlayer = false) => {
    if (!ref) return;
    if (allowPlayer && isSpecialPlayerRef(ref)) return;
    if (isSpecialPlayerRef(ref) && ref.toLowerCase() === 'self') return;
    if (roomObjects.length === 0) return;
    const found = resolveMflowObjectRef(ref, roomObjects, null);
    if (!found) {
      diagnostics.push({
        level: strictRefs ? 'error' : 'warning',
        line: loc.line,
        column: loc.column,
        message: `Unknown object "@${ref}". Spawn it in the room or check Scene outliner aliases.`,
      });
    }
  };

  const checkStmts = (stmts: MflowStmt[]) => {
    for (const st of stmts) {
      switch (st.kind) {
        case 'toggle':
          if (st.property === 'state' && st.target) {
            const stType = stateTypes.get(st.target);
            if (!stType) {
              diagnostics.push({
                level: 'error',
                line: st.loc.line,
                column: st.loc.column,
                message: `Cannot toggle unknown state "${st.target}".`,
              });
            } else if (stType !== 'bool') {
              diagnostics.push({
                level: 'error',
                line: st.loc.line,
                column: st.loc.column,
                message: `Cannot toggle "${st.target}" of type ${stType}; expected bool.`,
              });
            }
          } else {
            validateRef(st.target, st.loc, false);
          }
          break;
        case 'setProp':
        case 'door':
        case 'spin':
        case 'move':
        case 'scale':
        case 'color':
          validateRef(st.target, st.loc, false);
          break;
        case 'teleport':
          if (st.district && !MFLOW_ALLOWED_DISTRICTS.has(st.district)) {
            diagnostics.push({
              level: 'error',
              line: st.loc.line,
              column: st.loc.column,
              message: `Unknown district "${st.district}". Use: plaza, cinema, fair, boardwalk, or hillside.`,
            });
          }
          break;
        case 'sound':
          if (!MFLOW_ALLOWED_SOUNDS.has(st.name)) {
            diagnostics.push({
              level: 'warning',
              line: st.loc.line,
              column: st.loc.column,
              message: `Unknown sound "${st.name}". Built-ins: click, chime, door, whoosh, pop, bell, sparkle.`,
            });
          }
          break;
        case 'log':
          inferExprType(st.expr);
          break;
        case 'assign': {
          const targetType = stateTypes.get(st.name);
          const exprType = inferExprType(st.expr);
          if (!targetType) {
            diagnostics.push({
              level: 'error',
              line: st.loc.line,
              column: st.loc.column,
              message: `Unknown state variable "${st.name}".`,
            });
          } else if (exprType !== 'unknown' && targetType !== exprType) {
            diagnostics.push({
              level: 'error',
              line: st.loc.line,
              column: st.loc.column,
              message: `Type mismatch assigning to "${st.name}": expected ${targetType}, got ${exprType}.`,
            });
          }
          break;
        }
        case 'if': {
          const condType = inferExprType(st.condition);
          if (condType !== 'unknown' && condType !== 'bool') {
            diagnostics.push({
              level: 'error',
              line: st.loc.line,
              column: st.loc.column,
              message: `If condition must be bool, got ${condType}.`,
            });
          }
          checkStmts(st.thenBody);
          checkStmts(st.elseBody);
          break;
        }
        default:
          break;
      }
    }
  };

  for (const h of program.handlers) {
    if (h.trigger.kind === 'click') {
      validateRef(h.trigger.target, h.loc, false);
    } else if (h.trigger.kind === 'near') {
      validateRef(h.trigger.target, h.loc, true);
      if (h.trigger.radiusMeters <= 0 || h.trigger.radiusMeters > 120) {
        diagnostics.push({
          level: 'warning',
          line: h.loc.line,
          column: h.loc.column,
          message: `Proximity radius ${h.trigger.radiusMeters}m will be clamped to 0.5m–120m.`,
        });
      }
    } else if (h.trigger.kind === 'every' && h.trigger.intervalSec < 0.1) {
      diagnostics.push({
        level: 'warning',
        line: h.loc.line,
        column: h.loc.column,
        message: `Interval ${h.trigger.intervalSec}s is very fast; safely clamped to 0.1s minimum.`,
      });
    }
    checkStmts(h.body);
  }

  return diagnostics;
}

export function compileMflow(
  source: string,
  roomObjects: MflowRoomObjectRef[] = [],
  options: { strictRefs?: boolean } = {}
): MflowCompileResult {
  if (typeof source !== 'string' || !source.trim()) {
    return {
      program: null,
      diagnostics: [{ level: 'error', line: 1, column: 1, message: 'Script is empty.' }],
      ok: false,
    };
  }
  if (source.length > 24_000) {
    return {
      program: null,
      diagnostics: [{ level: 'error', line: 1, column: 1, message: 'Script exceeds 24,000 characters.' }],
      ok: false,
    };
  }
  const lexed = tokenizeMflow(source);
  const parser = new MflowParser(lexed.tokens);
  const program = parser.parseProgram();
  const semantic = checkMflowProgram(program, roomObjects, options.strictRefs ?? true);
  const diagnostics = [...lexed.diagnostics, ...parser.diagnostics, ...semantic];
  const hasErrors = diagnostics.some((d) => d.level === 'error');
  return {
    program: hasErrors ? null : program,
    diagnostics,
    ok: !hasErrors,
  };
}

// ==========================================
// 4. Safe Allow-Listed Sandbox Interpreter (NO eval, NO new Function)
// ==========================================

export interface MflowHost {
  toggleProp: (target: string | null, prop: 'glow' | 'light' | 'visible') => void;
  setProp: (target: string | null, prop: 'glow' | 'light' | 'visible', on: boolean) => void;
  doorAction: (target: string | null, action: 'open' | 'close') => void;
  spin: (target: string | null, radians: number) => void;
  move: (target: string | null, mode: 'by' | 'to', x: number, y: number, z: number) => void;
  scale: (target: string | null, x: number, y: number, z: number) => void;
  color: (target: string | null, hex: string) => void;
  teleport: (district: string | null, x: number | null, z: number | null) => void;
  openCinema: () => void;
  sound: (name: string) => void;
  say: (text: string) => void;
  log: (value: MflowValue) => void;
}

const MAX_EXEC_STEPS = 250;

export function createMflowStateMap(program: MflowProgram): Map<string, MflowValue> {
  const map = new Map<string, MflowValue>();
  for (const s of program.states) {
    map.set(s.name, s.initialValue);
  }
  return map;
}

function evalExpr(expr: MflowExpr, state: Map<string, MflowValue>): MflowValue {
  switch (expr.kind) {
    case 'literal':
      return expr.value;
    case 'ident':
      return state.get(expr.name) ?? false;
    case 'unary': {
      const v = evalExpr(expr.operand, state);
      if (expr.op === '!') return !Boolean(v);
      return -(Number(v) || 0);
    }
    case 'binary': {
      const l = evalExpr(expr.left, state);
      const r = evalExpr(expr.right, state);
      switch (expr.op) {
        case '==': return l === r;
        case '!=': return l !== r;
        case '<': return Number(l) < Number(r);
        case '>': return Number(l) > Number(r);
        case '<=': return Number(l) <= Number(r);
        case '>=': return Number(l) >= Number(r);
        case '&&': return Boolean(l) && Boolean(r);
        case '||': return Boolean(l) || Boolean(r);
        case '+':
          return typeof l === 'string' || typeof r === 'string'
            ? `${l}${r}`
            : Number(l) + Number(r);
        case '-':
          return Number(l) - Number(r);
      }
    }
  }
}

export function executeMflowBody(
  stmts: MflowStmt[],
  state: Map<string, MflowValue>,
  host: MflowHost
): { ok: true } | { ok: false; error: string } {
  let steps = 0;

  const runList = (list: MflowStmt[]): void => {
    for (const st of list) {
      if (++steps > MAX_EXEC_STEPS) {
        throw new Error(`Execution halted: exceeded ${MAX_EXEC_STEPS} safe steps.`);
      }
      switch (st.kind) {
        case 'toggle':
          if (st.property === 'state' && st.target) {
            state.set(st.target, !Boolean(state.get(st.target)));
          } else if (st.property !== 'state') {
            host.toggleProp(st.target, st.property);
          }
          break;
        case 'setProp':
          host.setProp(st.target, st.property, st.on);
          break;
        case 'door':
          host.doorAction(st.target, st.action);
          break;
        case 'spin':
          host.spin(st.target, st.radians);
          break;
        case 'move':
          host.move(st.target, st.mode, st.x, st.y, st.z);
          break;
        case 'scale':
          host.scale(st.target, st.x, st.y, st.z);
          break;
        case 'color':
          host.color(st.target, st.hex);
          break;
        case 'teleport':
          host.teleport(st.district, st.x, st.z);
          break;
        case 'openCinema':
          host.openCinema();
          break;
        case 'sound':
          host.sound(st.name);
          break;
        case 'say':
          host.say(st.text);
          break;
        case 'log':
          host.log(evalExpr(st.expr, state));
          break;
        case 'assign':
          state.set(st.name, evalExpr(st.expr, state));
          break;
        case 'if': {
          const cond = Boolean(evalExpr(st.condition, state));
          runList(cond ? st.thenBody : st.elseBody);
          break;
        }
      }
    }
  };

  try {
    runList(stmts);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// ==========================================
// 5. Built-in Web Audio SFX for `sound "..."`
// ==========================================

let sharedSfxCtx: AudioContext | null = null;

export function playMflowSound(name: string): void {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    if (!sharedSfxCtx) sharedSfxCtx = new Ctx();
    const ctx = sharedSfxCtx;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    switch (name) {
      case 'chime':
      case 'bell':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(784, now);
        osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.14);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        osc.start(now);
        osc.stop(now + 0.5);
        break;
      case 'door':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.25);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.3);
        break;
      case 'whoosh':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
        break;
      case 'sparkle':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(1760, now + 0.18);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.start(now);
        osc.stop(now + 0.28);
        break;
      case 'pop':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.06);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      case 'click':
      default:
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(620, now);
        osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.065);
        break;
    }
  } catch {
    // ignore audio playback restrictions
  }
}
