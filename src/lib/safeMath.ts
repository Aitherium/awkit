/**
 * Pure recursive-descent arithmetic expression evaluator.
 *
 * Replaces `eval(expr)` in CalculatorApp. Supports numeric literals
 * (including scientific notation like 1.5e-3), `+`, `-`, `*`, `/`, `%`, `**`,
 * unary `+`/`-`, and nested parentheses `( )`, plus calculator display
 * symbol normalization (`×`, `÷`, `−`, `—`, `^`, `π`).
 *
 * Strictly rejects ALL identifiers, function calls, property lookups,
 * assignments, semicolons, and arbitrary JavaScript syntax.
 */

const MAX_EXPR_LENGTH = 512
const MAX_PAREN_DEPTH = 64

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' | '**' }
  | { type: 'lparen' }
  | { type: 'rparen' }

function normalizeDisplaySymbols(raw: string): string {
  return raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-') // Unicode minus (U+2212)
    .replace(/—/g, '-') // Em-dash
    .replace(/π/g, `(${Math.PI})`)
    .replace(/\^/g, '**')
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  const n = expr.length

  while (i < n) {
    const ch = expr[i]

    if (/\s/.test(ch)) {
      i += 1
      continue
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' })
      i += 1
      continue
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' })
      i += 1
      continue
    }

    if (ch === '*' && expr[i + 1] === '*') {
      tokens.push({ type: 'op', value: '**' })
      i += 2
      continue
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%') {
      tokens.push({ type: 'op', value: ch })
      i += 1
      continue
    }

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      const slice = expr.slice(i)
      const match = slice.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/)
      if (!match) {
        throw new Error(`Invalid numeric literal at position ${i}`)
      }
      const text = match[0]
      // Reject trailing identifier characters glued to a number (e.g. 1e, 1abc, 0x10)
      const nextCh = expr[i + text.length]
      if (nextCh && /[a-zA-Z_$]/.test(nextCh)) {
        throw new Error(`Unexpected identifier after number at position ${i + text.length}`)
      }
      const num = Number(text)
      if (!Number.isFinite(num)) {
        throw new Error(`Non-finite numeric literal: ${text}`)
      }
      tokens.push({ type: 'number', value: num })
      i += text.length
      continue
    }

    throw new Error(`Disallowed token '${ch}' at position ${i}`)
  }

  return tokens
}

export function evaluateArithmetic(rawExpr: string): number {
  if (typeof rawExpr !== 'string') {
    throw new Error('Expression must be a string')
  }
  const normalized = normalizeDisplaySymbols(rawExpr).trim()
  if (!normalized) {
    throw new Error('Empty expression')
  }
  if (normalized.length > MAX_EXPR_LENGTH) {
    throw new Error('Expression exceeds maximum length')
  }

  const tokens = tokenize(normalized)
  if (tokens.length === 0) {
    throw new Error('Empty expression')
  }

  let pos = 0
  let depth = 0

  function peek(): Token | undefined {
    return tokens[pos]
  }

  function consume(): Token {
    return tokens[pos++]
  }

  function parseExpression(): number {
    let left = parseMulDiv()
    while (true) {
      const tok = peek()
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume()
        const right = parseMulDiv()
        left = tok.value === '+' ? left + right : left - right
      } else {
        break
      }
    }
    return left
  }

  function parseMulDiv(): number {
    let left = parseUnary()
    while (true) {
      const tok = peek()
      if (tok?.type === 'op' && (tok.value === '*' || tok.value === '/' || tok.value === '%')) {
        consume()
        const right = parseUnary()
        if (tok.value === '*') {
          left = left * right
        } else if (tok.value === '/') {
          if (right === 0) throw new Error('Division by zero')
          left = left / right
        } else {
          if (right === 0) throw new Error('Modulo by zero')
          left = left % right
        }
      } else {
        break
      }
    }
    return left
  }

  function parseUnary(): number {
    const tok = peek()
    if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume()
      const val = parseUnary()
      return tok.value === '-' ? -val : +val
    }
    return parsePower()
  }

  function parsePower(): number {
    const base = parsePrimary()
    const tok = peek()
    if (tok?.type === 'op' && tok.value === '**') {
      consume()
      const exponent = parseUnary()
      return Math.pow(base, exponent)
    }
    return base
  }

  function parsePrimary(): number {
    const tok = peek()
    if (!tok) {
      throw new Error('Unexpected end of expression')
    }
    if (tok.type === 'number') {
      consume()
      return tok.value
    }
    if (tok.type === 'lparen') {
      consume()
      depth += 1
      if (depth > MAX_PAREN_DEPTH) {
        throw new Error('Parenthesis nesting too deep')
      }
      const val = parseExpression()
      depth -= 1
      const closing = peek()
      if (closing?.type !== 'rparen') {
        throw new Error('Unmatched opening parenthesis')
      }
      consume()
      return val
    }
    throw new Error('Unexpected token in expression')
  }

  const result = parseExpression()
  if (pos !== tokens.length) {
    throw new Error('Unexpected trailing tokens in expression')
  }
  if (!Number.isFinite(result)) {
    throw new Error('Result is not a finite number')
  }
  return result
}
