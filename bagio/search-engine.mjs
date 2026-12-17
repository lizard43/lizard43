// BAGIO unified message evaluation — v20261216-0002
// null denotes an unresolved body; false and true are definitive.
const normalize = value => String(value ?? "").replace(/\s+/g," ").toLocaleLowerCase("en-US");
export function evaluateQuery(ast, message, body, includeBody = true) {
  if (!ast) return true;
  if (ast.type === "not") {
    const x = evaluateQuery(ast.child,message,body,includeBody);
    return x === null ? null : !x;
  }
  if (ast.type === "and" || ast.type === "or") {
    const a = evaluateQuery(ast.left,message,body,includeBody);
    if (ast.type === "and" && a === false) return false;
    if (ast.type === "or" && a === true) return true;
    const b = evaluateQuery(ast.right,message,body,includeBody);
    if (ast.type === "and") return b === false ? false : a === null || b === null ? null : true;
    return b === true ? true : a === null || b === null ? null : false;
  }
  const match = value => normalize(value).includes(normalize(ast.value));
  const matchBody = () => !includeBody ? false : body === undefined ? null : match(body);
  switch (ast.field) {
    case "from": return [message.sender,message.senderName,message.senderAddress].some(match);
    case "subject": return match(message.subject);
    case "body": return matchBody();
    case "id": return String(message.number) === String(Number(ast.value));
    case "after": return Date.parse(message.date) >= ast.boundary;
    case "before": return Date.parse(message.date) < ast.boundary;
    default: return [message.number,message.date,message.sender,message.subject].some(match) || matchBody();
  }
}
