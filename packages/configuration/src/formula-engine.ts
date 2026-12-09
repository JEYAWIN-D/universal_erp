import { Decimal } from 'decimal.js';

type TokenType = 'NUMBER' | 'IDENT' | 'OP' | 'LPAREN' | 'RPAREN' | 'COMMA' | 'EOF';

interface Token {
  type: TokenType;
  value: string;
}

const MAX_OPERATIONS = 500;

/**
 * Safe, sandboxed expression evaluator (D-6).
 * Uses a recursive-descent parser + decimal.js. Never uses eval() or new Function().
 */
export function evaluateSafeFormula(
  expression: string,
  variables: Record<string, string | number>,
): string {
  const tokens = tokenize(expression);
  let pos = 0;
  let ops = 0;

  function tick() {
    ops += 1;
    if (ops > MAX_OPERATIONS) {
      throw new Error('Formula exceeded maximum operation limit');
    }
  }

  function peek(): Token {
    return tokens[pos] ?? { type: 'EOF', value: '' };
  }

  function consume(expected?: TokenType): Token {
    const tok = peek();
    if (expected && tok.type !== expected) {
      throw new Error(`Expected ${expected}, got ${tok.type} (${tok.value})`);
    }
    pos += 1;
    return tok;
  }

  function parseComparison(): Decimal {
    let left = parseAddSub();
    while (peek().type === 'OP' && ['>', '<', '>=', '<=', '=='].includes(peek().value)) {
      tick();
      const op = consume().value;
      const right = parseAddSub();
      if (op === '>') left = new Decimal(left.gt(right) ? 1 : 0);
      else if (op === '<') left = new Decimal(left.lt(right) ? 1 : 0);
      else if (op === '>=') left = new Decimal(left.gte(right) ? 1 : 0);
      else if (op === '<=') left = new Decimal(left.lte(right) ? 1 : 0);
      else if (op === '==') left = new Decimal(left.eq(right) ? 1 : 0);
    }
    return left;
  }

  function parseAddSub(): Decimal {
    let left = parseMulDiv();
    while (peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
      tick();
      const op = consume().value;
      const right = parseMulDiv();
      left = op === '+' ? left.plus(right) : left.minus(right);
    }
    return left;
  }

  function parseMulDiv(): Decimal {
    let left = parsePrimary();
    while (peek().type === 'OP' && (peek().value === '*' || peek().value === '/')) {
      tick();
      const op = consume().value;
      const right = parsePrimary();
      if (op === '/') {
        if (right.isZero()) throw new Error('Division by zero in formula');
        left = left.div(right);
      } else {
        left = left.times(right);
      }
    }
    return left;
  }

  function parsePrimary(): Decimal {
    tick();
    const tok = peek();
    if (tok.type === 'NUMBER') {
      consume();
      return new Decimal(tok.value);
    }
    if (tok.type === 'LPAREN') {
      consume('LPAREN');
      const val = parseComparison();
      consume('RPAREN');
      return val;
    }
    if (tok.type === 'IDENT') {
      const name = consume().value;
      if (peek().type === 'LPAREN') {
        consume('LPAREN');
        const args: Decimal[] = [];
        if (peek().type !== 'RPAREN') {
          args.push(parseComparison());
          while (peek().type === 'COMMA') {
            consume('COMMA');
            args.push(parseComparison());
          }
        }
        consume('RPAREN');
        return callWhitelistedFn(name, args);
      }
      const raw = variables[name];
      if (raw === undefined) {
        throw new Error(`Unknown formula variable: ${name}`);
      }
      return new Decimal(raw);
    }
    throw new Error(`Unexpected token: ${tok.type} (${tok.value})`);
  }

  const result = parseComparison();
  if (peek().type !== 'EOF') {
    throw new Error(`Unexpected trailing token: ${peek().value}`);
  }
  return result.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

function callWhitelistedFn(name: string, args: Decimal[]): Decimal {
  switch (name.toUpperCase()) {
    case 'MIN':
      if (args.length < 1) throw new Error('MIN requires at least 1 argument');
      return Decimal.min(...args);
    case 'MAX':
      if (args.length < 1) throw new Error('MAX requires at least 1 argument');
      return Decimal.max(...args);
    case 'ROUND':
      if (args.length !== 2) throw new Error('ROUND(value, decimals) requires 2 arguments');
      return args[0]!.toDecimalPlaces(args[1]!.toNumber(), Decimal.ROUND_HALF_UP);
    case 'IF':
      if (args.length !== 3) throw new Error('IF(cond, trueVal, falseVal) requires 3 arguments');
      return args[0]!.isZero() ? args[2]! : args[1]!;
    default:
      throw new Error(`Function not whitelisted: ${name}`);
  }
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/\d/.test(ch)) {
      let num = '';
      while (i < input.length && /[\d.]/.test(input[i]!)) {
        num += input[i]!;
        i += 1;
      }
      tokens.push({ type: 'NUMBER', value: num });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i]!)) {
        ident += input[i]!;
        i += 1;
      }
      tokens.push({ type: 'IDENT', value: ident });
      continue;
    }
    if (ch === '(') { tokens.push({ type: 'LPAREN', value: ch }); i += 1; continue; }
    if (ch === ')') { tokens.push({ type: 'RPAREN', value: ch }); i += 1; continue; }
    if (ch === ',') { tokens.push({ type: 'COMMA', value: ch }); i += 1; continue; }
    const two = input.slice(i, i + 2);
    if (['>=', '<=', '=='].includes(two)) {
      tokens.push({ type: 'OP', value: two });
      i += 2;
      continue;
    }
    if (['+', '-', '*', '/', '>', '<'].includes(ch)) {
      tokens.push({ type: 'OP', value: ch });
      i += 1;
      continue;
    }
    throw new Error(`Illegal character in formula: ${ch}`);
  }
  tokens.push({ type: 'EOF', value: '' });
  return tokens;
}
