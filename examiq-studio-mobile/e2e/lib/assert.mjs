import assert from 'node:assert/strict';

export class TestRunner {
  constructor(options = {}) {
    this.json = Boolean(options.json);
    this.results = [];
  }

  async runTests(tests, context = {}) {
    for (const tc of tests) {
      const start = Date.now();
      try {
        await tc.fn(context);
        const durationMs = Date.now() - start;
        const entry = {
          id: tc.id,
          tier: tc.tier,
          feature: tc.feature || null,
          kind: tc.kind || 'unit',
          name: tc.name,
          status: 'pass',
          durationMs,
        };
        this.results.push(entry);
        if (!this.json) {
          console.log(`  [PASS] ${tc.id} — ${tc.name} (${durationMs}ms)`);
        }
      } catch (err) {
        const durationMs = Date.now() - start;
        const message = err && err.message ? err.message : String(err);
        const stack = err && err.stack ? err.stack : '';
        const entry = {
          id: tc.id,
          tier: tc.tier,
          feature: tc.feature || null,
          kind: tc.kind || 'unit',
          name: tc.name,
          status: 'fail',
          durationMs,
          error: message,
          stack,
        };
        this.results.push(entry);
        if (!this.json) {
          console.error(`  [FAIL] ${tc.id} — ${tc.name} (${durationMs}ms)`);
          console.error(`         ${message}`);
        }
      }
    }
  }

  getSummary() {
    const total = this.results.length;
    const passed = this.results.filter((r) => r.status === 'pass').length;
    const failed = total - passed;
    return {
      total,
      passed,
      failed,
      success: failed === 0 && total > 0,
      results: this.results,
    };
  }

  printSummary(label = 'E2E Summary') {
    const summary = this.getSummary();
    if (this.json) {
      console.log(JSON.stringify({ label, ...summary }, null, 2));
    } else {
      console.log(`\n=== ${label} ===`);
      console.log(`Total: ${summary.total} | Passed: ${summary.passed} | Failed: ${summary.failed}`);
      if (summary.failed > 0) {
        console.log('\nFailures:');
        for (const r of summary.results.filter((x) => x.status === 'fail')) {
          console.log(`  - ${r.id} (${r.name}): ${r.error}`);
        }
      }
    }
    return summary;
  }
}

export const expect = {
  ok(val, message) {
    assert.ok(val, message);
  },
  equal(actual, expected, message) {
    assert.strictEqual(actual, expected, message);
  },
  notEqual(actual, expected, message) {
    assert.notStrictEqual(actual, expected, message);
  },
  deepEqual(actual, expected, message) {
    assert.deepStrictEqual(actual, expected, message);
  },
  gte(actual, min, message) {
    assert.ok(
      typeof actual === 'number' && !Number.isNaN(actual) && actual >= min,
      message || `Expected ${actual} >= ${min}`
    );
  },
  gt(actual, min, message) {
    assert.ok(
      typeof actual === 'number' && !Number.isNaN(actual) && actual > min,
      message || `Expected ${actual} > ${min}`
    );
  },
  lte(actual, max, message) {
    assert.ok(
      typeof actual === 'number' && !Number.isNaN(actual) && actual <= max,
      message || `Expected ${actual} <= ${max}`
    );
  },
  match(actual, regex, message) {
    assert.match(String(actual), regex, message);
  },
  notMatch(actual, regex, message) {
    assert.doesNotMatch(String(actual), regex, message);
  },
  includes(haystack, needle, message) {
    if (Array.isArray(haystack)) {
      assert.ok(
        haystack.includes(needle),
        message || `Expected array ${JSON.stringify(haystack)} to include ${JSON.stringify(needle)}`
      );
    } else {
      assert.ok(
        String(haystack).includes(String(needle)),
        message || `Expected string to include ${JSON.stringify(needle)}`
      );
    }
  },
  notIncludes(haystack, needle, message) {
    if (Array.isArray(haystack)) {
      assert.ok(
        !haystack.includes(needle),
        message || `Expected array not to include ${JSON.stringify(needle)}`
      );
    } else {
      assert.ok(
        !String(haystack).includes(String(needle)),
        message || `Expected string not to include ${JSON.stringify(needle)}`
      );
    }
  },
  async rejects(promiseOrFn, matcher, message) {
    const promise = typeof promiseOrFn === 'function' ? promiseOrFn() : promiseOrFn;
    await assert.rejects(promise, matcher, message);
  },
  doesNotThrow(fn, message) {
    assert.doesNotThrow(fn, message);
  },
};
