// Safe formulas: "2*sin(t) + pi/4" becomes a function, by a small parser of its
// own (never eval). Browser: window.RenExpr. Node: require(...).
(function initExpr(root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RenExpr = api;
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  "use strict";

  const MATH_FUNCTIONS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp,
    ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, floor: Math.floor, ceil: Math.ceil,
    round: Math.round, sign: Math.sign, sec: (v) => 1 / Math.cos(v), csc: (v) => 1 / Math.sin(v), cot: (v) => 1 / Math.tan(v),
    min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2,
    // Piecewise helpers: if(c, a, b), mod, step/heaviside, clamp…
    if: (condition, a, b) => (condition ? a : b), mod: (a, b) => ((a % b) + b) % b, step: (v) => (v >= 0 ? 1 : 0), heaviside: (v) => (v >= 0 ? 1 : 0),
    clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)), hypot: Math.hypot, sgn: Math.sign, trunc: Math.trunc, frac: (v) => v - Math.floor(v), cbrt: Math.cbrt, exp2: (v) => 2 ** v,
  };
  const MATH_CONSTANTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };

  // Sums and products over an index: sum(expr, k, 1, 49) or sum(k, 1, 49, expr).
  const SERIES_FUNCTIONS = new Set(["sum", "prod", "product"]);
  const SUPERSCRIPTS = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };

  // Repairs common ways models write math before it is parsed.
  function tidyExpression(source) {
    let value = String(source || "").trim();
    value = value.replace(/^\$+|\$+$/g, "").replace(/\\left|\\right/g, "");
    for (let pass = 0; pass < 4; pass += 1) value = value.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "(($1)/($2))");
    value = value.replace(/\\sqrt\s*\{([^{}]*)\}/g, "sqrt($1)").replace(/\\(cdot|times)/g, "*").replace(/\\div/g, "/");
    value = value.replace(/\\([a-zA-Z]+)/g, "$1").replace(/[{]/g, "(").replace(/[}]/g, ")");
    value = value.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)/g, (run) => `^(${[...run].map((ch) => SUPERSCRIPTS[ch]).join("")})`);
    value = value.replace(/√\s*\(/g, "sqrt(").replace(/√\s*([a-zA-Z0-9.]+)/g, "sqrt($1)");
    for (let pass = 0; pass < 3; pass += 1) value = value.replace(/\|([^|]+)\|/g, "abs($1)");
    value = value.replace(/\*\*/g, "^").replace(/π/g, "pi").replace(/[·×⋅]/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-").replace(/\[/g, "(").replace(/\]/g, ")");
    value = value.replace(/≤|\\le(?:q)?\b/g, "<=").replace(/≥|\\ge(?:q)?\b/g, ">=").replace(/≠|\\neq?\b/g, "!=").replace(/\band\b/gi, "&&").replace(/\bor\b/gi, "||");
    return value;
  }

  function tokenize(source) {
    const tokens = [];
    const input = tidyExpression(source);
    let index = 0;
    while (index < input.length) {
      const ch = input[index];
      if (/\s/.test(ch)) { index += 1; continue; }
      const numberMatch = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(input.slice(index));
      if (numberMatch) {
        tokens.push({ type: "num", value: Number(numberMatch[0]) });
        index += numberMatch[0].length;
        continue;
      }
      const name = /^[a-zA-Z_][a-zA-Z_0-9]*/.exec(input.slice(index));
      if (name) {
        tokens.push({ type: "name", value: name[0].toLowerCase() });
        index += name[0].length;
        continue;
      }
      // Comparisons and logic for piecewise functions: x < 0 ? -x : x.
      const pair = input.slice(index, index + 2);
      if (["<=", ">=", "==", "!=", "&&", "||"].includes(pair)) {
        tokens.push({ type: pair });
        index += 2;
        continue;
      }
      if ("+-*/^(),<>?:!".includes(ch)) {
        tokens.push({ type: ch });
        index += 1;
        continue;
      }
      if (ch === "=") {
        tokens.push({ type: "==" });
        index += 1;
        continue;
      }
      throw new Error(`Unexpected "${ch}" in expression.`);
    }
    // Implicit multiplication: 2x, 3(x+1), (x+1)(x-1), x sin(x).
    const isFunction = (token) => token?.type === "name" && (MATH_FUNCTIONS[token.value] || SERIES_FUNCTIONS.has(token.value));
    const output = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const current = tokens[i];
      const previous = output[output.length - 1];
      if (previous) {
        const leftValue = previous.type === "num" || previous.type === ")" || (previous.type === "name" && !isFunction(previous));
        const rightValue = current.type === "num" || current.type === "(" || current.type === "name";
        if (leftValue && rightValue && !(previous.type === "num" && current.type === "num")) output.push({ type: "*" });
      }
      output.push(current);
    }
    return output;
  }

  function parseTokens(tokens, variables, label) {
    let position = 0;
    const peek = () => tokens[position];
    const take = (type) => {
      const token = tokens[position];
      if (!token || (type && token.type !== type)) throw new Error(`Expected ${type || "a value"} in "${label}".`);
      position += 1;
      return token;
    };
    const vars = new Set(variables);
    // Top-level argument slices of the call whose "(" is at position.
    function callArguments() {
      take("(");
      const slices = [];
      let depth = 0;
      let start = position;
      for (; position < tokens.length; position += 1) {
        const token = tokens[position];
        if (token.type === "(") depth += 1;
        else if (token.type === ")") {
          if (depth === 0) break;
          depth -= 1;
        } else if (token.type === "," && depth === 0) {
          slices.push(tokens.slice(start, position));
          start = position + 1;
        }
      }
      slices.push(tokens.slice(start, position));
      take(")");
      return slices;
    }
    function series(name) {
      const args = callArguments();
      if (args.length !== 4) throw new Error(`${name}() needs (expression, k, from, to) in "${label}".`);
      const single = (slice) => slice.length === 1 && slice[0].type === "name" ? slice[0].value : null;
      let [body, index, from, to] = args;
      if (!single(index) && single(body)) [index, from, to, body] = args;
      const variable = single(index);
      if (!variable) throw new Error(`${name}() needs an index name such as k in "${label}".`);
      const term = parseTokens(body, [...vars, variable], label);
      const lo = parseTokens(from, [...vars], label);
      const hi = parseTokens(to, [...vars], label);
      const product = name !== "sum";
      return (scope) => {
        const a = Math.round(lo(scope));
        const b = Math.round(hi(scope));
        if (!Number.isFinite(a) || !Number.isFinite(b) || b - a > 5000) return NaN;
        let total = product ? 1 : 0;
        const local = { ...scope };
        for (let k = a; k <= b; k += 1) {
          local[variable] = k;
          const value = term(local);
          total = product ? total * value : total + value;
        }
        return total;
      };
    }
    function primary() {
      const token = take();
      if (token.type === "num") return () => token.value;
      if (token.type === "(") {
        const inner = ternary();
        take(")");
        return inner;
      }
      if (token.type === "!") {
        const inner = unary();
        return (scope) => (inner(scope) ? 0 : 1);
      }
      if (token.type === "-") {
        const inner = power();
        return (scope) => -inner(scope);
      }
      if (token.type === "+") return power();
      if (token.type === "name") {
        if (SERIES_FUNCTIONS.has(token.value) && peek()?.type === "(") return series(token.value);
        if (MATH_FUNCTIONS[token.value]) {
          const fn = MATH_FUNCTIONS[token.value];
          if (peek()?.type === "(") {
            const args = callArguments().map((slice) => parseTokens(slice, [...vars], label));
            return (scope) => fn(...args.map((arg) => arg(scope)));
          }
          // "sin x", "ln abs(x)": the function applies to the next factor.
          const argument = power();
          return (scope) => fn(argument(scope));
        }
        if (vars.has(token.value)) return (scope) => scope[token.value];
        if (Object.hasOwn(MATH_CONSTANTS, token.value)) return () => MATH_CONSTANTS[token.value];
        throw new Error(`Unknown name "${token.value}" in "${label}". Use ${[...vars].join(", ")}, pi, e, functions like sin, sqrt, ln, and sum(expr, k, 1, n).`);
      }
      throw new Error(`Unexpected token in "${label}".`);
    }
    function power() {
      const base = primary();
      if (peek()?.type === "^") {
        take("^");
        const exponent = unary();
        return (scope) => Math.pow(base(scope), exponent(scope));
      }
      return base;
    }
    function unary() {
      if (peek()?.type === "-") { take("-"); const inner = unary(); return (scope) => -inner(scope); }
      if (peek()?.type === "+") { take("+"); return unary(); }
      return power();
    }
    function term() {
      let left = unary();
      while (peek() && (peek().type === "*" || peek().type === "/")) {
        const op = take().type;
        const right = unary();
        const l = left;
        left = op === "*" ? (scope) => l(scope) * right(scope) : (scope) => l(scope) / right(scope);
      }
      return left;
    }
    function expression() {
      let left = term();
      while (peek() && (peek().type === "+" || peek().type === "-")) {
        const op = take().type;
        const right = term();
        const l = left;
        left = op === "+" ? (scope) => l(scope) + right(scope) : (scope) => l(scope) - right(scope);
      }
      return left;
    }
    function comparison() {
      let left = expression();
      while (peek() && ["<", "<=", ">", ">=", "==", "!="].includes(peek().type)) {
        const op = take().type;
        const right = expression();
        const l = left;
        left = (scope) => {
          const a = l(scope); const b = right(scope);
          const result = op === "<" ? a < b : op === "<=" ? a <= b : op === ">" ? a > b : op === ">=" ? a >= b : op === "==" ? Math.abs(a - b) < 1e-12 : Math.abs(a - b) >= 1e-12;
          return result ? 1 : 0;
        };
      }
      return left;
    }
    function logicalAnd() {
      let left = comparison();
      while (peek()?.type === "&&") {
        take("&&");
        const right = comparison();
        const l = left;
        left = (scope) => (l(scope) && right(scope) ? 1 : 0);
      }
      return left;
    }
    function logicalOr() {
      let left = logicalAnd();
      while (peek()?.type === "||") {
        take("||");
        const right = logicalAnd();
        const l = left;
        left = (scope) => (l(scope) || right(scope) ? 1 : 0);
      }
      return left;
    }
    function ternary() {
      const condition = logicalOr();
      if (peek()?.type !== "?") return condition;
      take("?");
      const yes = ternary();
      take(":");
      const no = ternary();
      return (scope) => (condition(scope) ? yes(scope) : no(scope));
    }
    if (!tokens.length) throw new Error(`Missing a value in "${label}".`);
    const compiled = ternary();
    if (position < tokens.length) throw new Error(`Could not read the end of "${label}".`);
    return compiled;
  }

  function compileExpression(source, variables = ["x"]) {
    const cleaned = String(source || "").trim().replace(/^(?:[a-z]\s*\(\s*[a-z]\s*\)|y)\s*=\s*/i, "");
    if (!cleaned) throw new Error("The expression is empty.");
    if (cleaned.length > 4000) throw new Error("The expression is too long; use sum(expr, k, 1, n) for a series.");
    const label = cleaned.length > 120 ? `${cleaned.slice(0, 117)}…` : cleaned;
    const compiled = parseTokens(tokenize(cleaned), variables, label);
    return (scope) => {
      const value = compiled(scope);
      return typeof value === "number" ? value : NaN;
    };
  }

  return { compileExpression };
});
