// BAGIO advanced query parser — v20261216-0003
const fields = new Set(["from", "subject", "body", "id", "after", "before"]);
function tokens(source) {
  const out = [];
  let i = 0;
  while (i < source.length) {
    if (/\s/.test(source[i])) { i++; continue; }
    const pos = i, ch = source[i];
    if ("()|-".includes(ch)) {
      out.push({ type: ch === "|" ? "OR" : ch === "-" ? "NOT" : ch, pos }); i++; continue;
    }
    if (ch === '"') {
      let value = "", closed = false; i++;
      while (i < source.length) {
        const c = source[i++];
        if (c === '"') { closed = true; break; }
        if (c === "\\" && i < source.length) value += source[i++];
        else value += c;
      }
      if (!closed || !value.trim()) throw new SyntaxError("Unclosed or empty phrase at " + (pos + 1));
      out.push({ type: "TERM", value, pos, phrase: true }); continue;
    }
    const qualifier = /^[a-zA-Z]+:/.exec(source.slice(i));
    if (qualifier) {
      const value = qualifier[0].slice(0,-1).toLowerCase();
      if (!fields.has(value)) throw new SyntaxError("Unknown field: " + value);
      out.push({type:"FIELD",value,pos}); i += qualifier[0].length; continue;
    }
    let value = "";
    while (i < source.length && !/[\s()|"]/.test(source[i])) {
      const c = source[i++];
      if (c === "\\" && i < source.length) value += source[i++];
      else value += c;
    }
    out.push({ type: /^(AND|OR|NOT)$/i.test(value) ? value.toUpperCase() : "TERM", value, pos });
  }
  return out;
}
function dateBoundary(value) {
  const date = /^\d{4}$/.test(value) ? value + "-01-01" : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new SyntaxError("Use YYYY or YYYY-MM-DD for dates");
  const ms = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0,10) !== date) throw new SyntaxError("Invalid date: " + value);
  return ms;
}
export function parseQuery(source) {
  if (source.length > 2048) throw new SyntaxError("Search is too long");
  const list = tokens(source); let i = 0;
  const peek = () => list[i]?.type;
  const take = type => peek() === type ? list[i++] : null;
  const need = type => { const t = take(type); if (!t) throw new SyntaxError("Expected " + type + " at " + ((list[i]?.pos ?? source.length) + 1)); return t; };
  function atom() {
    if (take("(")) { const result = or(); need(")"); return result; }
    const field = take("FIELD")?.value ?? null;
    const t = need("TERM");
    if (field === "id" && !/^\d+$/.test(t.value)) throw new SyntaxError("id requires a message number");
    const boundary = field === "after" || field === "before" ? dateBoundary(t.value) : null;
    return {type:"term", field, value:t.value.toLocaleLowerCase("en-US"), phrase:!!t.phrase, boundary};
  }
  function unary() { return take("NOT") ? {type:"not", child:unary()} : atom(); }
  function and() {
    let left = unary();
    while (peek() === "AND" || ["TERM","FIELD","NOT","("].includes(peek())) {
      take("AND"); left = {type:"and",left,right:unary()};
    }
    return left;
  }
  function or() {
    let left = and();
    while (take("OR")) left = {type:"or",left,right:and()};
    return left;
  }
  if (!list.length) return null;
  if (list.length > 256) throw new SyntaxError("Too many search terms");
  const ast = or();
  if (i !== list.length) throw new SyntaxError("Unexpected token at " + (list[i].pos + 1));
  return ast;
}
export function positiveTerms(ast, negated = false) {
  if (!ast) return [];
  if (ast.type === "not") return positiveTerms(ast.child,!negated);
  if (ast.type === "term") return !negated && (!ast.field || ast.field === "body") ? [ast.value] : [];
  return [...positiveTerms(ast.left,negated),...positiveTerms(ast.right,negated)];
}
export function requiresBody(ast) {
  if (!ast) return false;
  if (ast.type === "term") return ast.field === "body";
  if (ast.type === "not") return requiresBody(ast.child);
  return requiresBody(ast.left) || requiresBody(ast.right);
}
