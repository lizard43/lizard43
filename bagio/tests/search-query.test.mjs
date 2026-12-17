import test from 'node:test';
import assert from 'node:assert/strict';
import {parseQuery, positiveTerms, requiresBody} from '../search-query.mjs';
import {evaluateQuery} from '../search-engine.mjs';

const message = {number: 42, sender:'Tony Miller <example@example.org>', subject:'ROM competition', date:'2005-02-01T00:00:00Z'};
const run = (q, body, enabled=true) => evaluateQuery(parseQuery(q),message,body,enabled);

test('Boolean precedence, grouping, pipe alias and implicit AND', () => {
  assert.equal(run('contest OR competition AND bytes','unrelated'),false);
  assert.equal(run('(contest OR competition) AND bytes','saved bytes'),true);
  assert.equal(run('contest|competition|compete|bet|prize',''),true);
  assert.equal(run('competition bytes','saved bytes'),true);
  assert.equal(run('contest OR competition',''),true);
});
test('phrases and technical punctuation', () => {
  assert.equal(run('"save bytes"','save\n bytes'),true);
  assert.equal(run('"save bytes"','save some bytes'),false);
  assert.equal(run('Z80 $FF non-block','Z80 $FF non-block'),true);
  assert.equal(run('"ROM competition"',''),true);
  assert.equal(run('"competition bytes"','bytes'),false);
});
test('field filters and boundaries', () => {
  assert.equal(run('from:"Tony Miller" subject:ROM body:bytes id:42 after:2005 before:2006','bytes'),true);
  assert.equal(run('before:2005',''),false);
  assert.equal(run('after:2005-02-01',''),true);
  assert.equal(run('before:2005-02-01',''),false);
  assert.equal(run('id:4',''),false);
  assert.equal(requiresBody(parseQuery('NOT body:basic')),true);
});
test('unknown bodies do not satisfy NOT or cross-field AND prematurely', () => {
  assert.equal(run('ROM -basic',undefined),null);
  assert.equal(run('ROM -basic','BASIC'),false);
  assert.equal(run('ROM -basic','assembly'),true);
  assert.equal(run('ROM -basic',undefined,false),true);
  assert.equal(run('competition bytes',undefined),null);
  assert.equal(run('subject:ROM OR bytes',undefined),true);
  assert.equal(run('subject:other AND bytes',undefined),false);
  assert.equal(run('NOT (subject:ROM OR bytes)',undefined),false);
});
test('invalid syntax', () => {
  for (const query of ['(contest OR','"unclosed','subject:','OR bytes','bytes AND','unknown:abc','id:abc','after:2025-02-30','before:tomorrow','()']) {
    assert.throws(()=>parseQuery(query), SyntaxError, query);
  }
});
test('positive snippet terms', () => {
  assert.deepEqual(positiveTerms(parseQuery('(contest OR competition) AND bytes -basic from:"Tony Miller"')),['contest','competition','bytes']);
});
test('empty query', () => {
  assert.equal(parseQuery('  '),null);
  assert.equal(evaluateQuery(null,message,undefined),true);
});

test('case-insensitive operators and quoted literal operators', () => {
  for (const query of ['Contest and byte','Contest AND byte','Contest And Byte','contest byte']) {
    assert.equal(run(query,'contest byte'),true);
    assert.equal(run(query,'contest only'),false);
    assert.deepEqual(positiveTerms(parseQuery(query)),['contest','byte']);
  }
  assert.equal(run('contest or competition',''),true);
  assert.equal(run('ROM not basic','BASIC'),false);
  assert.equal(run('"and"','bread and butter'),true);
  assert.equal(run('"and"','bread'),false);
});
